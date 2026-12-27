---
description: The three test lanes (unit, smoke, browser), the smoke lane's invariants, the node-only decision and its jsdom exception, the portal traps, spec conventions, and the per-edit budget.
paths:
  - '**/*.test.ts'
  - '**/*.test.tsx'
  - 'tests/**'
  - 'src/test-support/**'
  - 'vitest.config.ts'
  - 'vitest.smoke.config.ts'
  - 'playwright.config.ts'
  - 'scripts/select-unit-specs.mjs'
  - 'scripts/assert-preview-host.mjs'
  - 'scripts/playwright-version.mjs'
  - '.claude/hooks/unit-test.mjs'
  - '.github/workflows/ci.yml'
  - '.github/workflows/production-smoke.yml'
  - '.github/workflows/browser-cache.yml'
---

# Testing

This file is also a path-scoped rule: `.claude/rules/testing.md` symlinks here, so it loads
when a session reads a spec, a vitest config or the test tooling. The always-loaded summary —
the validation policy and the never-rules — is the root `AGENTS.md` § Testing.

Four lanes, each named by its own config. Two are vitest:

- the **unit** lane (`vitest.config.ts`, node) and the **smoke** lane
  (`vitest.smoke.config.ts`, fetch against a deployed preview), kept separate so the fast one
  never touches the network. `pnpm test:smoke` needs `PREVIEW_URL` and skips gracefully without
  one; in CI the job **publishes its own Workers preview** and reads the address its publish step
  returned (#282). The **same** specs run against production, fired by the deploy
  (`production-smoke.yml`) — § "The PR gate can only ever read a preview".
  Two drive a real browser:

- the **browser** lane, `pnpm test:browser` (`playwright.config.ts`): this commit's build of the
  widget in Chromium, on the real host pages, every request answered from fixtures.
- the **accessibility** gate, `pnpm test:a11y` (`scripts/check-a11y.mjs`, #432), over the built
  component library, in CI's `gate` job after `pnpm ladle:build`.

The last two drive the same Chromium, keyed on the pinned `playwright` devDependency, and one
warmed cache serves both — § "The browser lane".

**Coverage is gated on a floor that only rises.** `pnpm test:coverage` is the unit lane with V8
coverage on, so a pull request that lands a view with no spec reds the gate. Each figure sits a
point under the whole number below a measured run: the specs that read the real clock move a
figure without a commit, and the floor is there to catch a slide, not that jitter.
`scripts/ci-workflows.test.ts` pins a floor on all four figures and refuses `autoUpdate`; the
rule for moving one sits with the numbers in `vitest.config.ts`, which names `src/**` outright so
a source file no spec loads counts as uncovered.
`ci.yml`'s gate job runs the lane through this script and writes the totals to the job summary;
the per-edit hook and the lean gate stay on `pnpm test:run`. ⚠ `@vitest/coverage-v8`
is pinned exactly, because its peer range is one exact `vitest` version: bump the two together.
Read the figures off a run, never off a doc.

## The smoke lane's three invariants (issues #99, #138)

- **A green Smoke check means the specs ran — nothing more.** Given no `PREVIEW_URL` the specs
  skip themselves (`test.skipIf(skipWithoutPreview)`), so the **job** is what makes a missing
  preview loud: exactly three states skip quietly and every other route to no preview fails it,
  as § "Why a red Smoke check says which kind of red" holds. If you add a spec, guard it with
  `test.skipIf(skipWithoutPreview)` like its siblings — the loudness belongs to the job, not the
  spec.
- **A 200 status is not proof of anything.** `assets.not_found_handling` serves the SPA shell, so
  Cloudflare answers **200 `text/html`** for any path that is not a built asset, as
  `public/_redirects` did on Pages before #283. A spec asserting `res.status === 200` therefore
  passes for a missing file too. Assert on the body or the content type instead.
- **A green Smoke check proves the specs ran against THIS commit's build, on the app's OWN
  Worker** (issues #138, #282). The address comes from our own publish step, so the provenance
  half of this invariant is structural: nothing is scraped, nothing is derived from a branch
  name, and no text anyone can edit is read at all. Two questions survive that, and the lane
  answers each separately.

  **Which build.** `wrangler versions upload --preview-alias pr-<n>` prints two addresses, both
  ours: the `pr-<n>` alias follows the pull request across pushes, and the version URL is fixed
  to the version just uploaded. ⚠ The specs must read the **pinned** one — reading the alias
  would let a later push's build answer for this commit's, which is #138's defect in its Workers
  spelling.

  ⚠ **Never publish with `wrangler preview`.** For an assets-only Worker it uploads a placeholder
  worker, and the platform then serves the SPA fallback to browser navigations alone. Node's
  `fetch` always sends `cors`, so a deep link came back 404 on the preview while production,
  deployed by `wrangler deploy`, served the shell to every client (PR #299). A preview that routes
  differently from production is the silent divergence this lane exists to refuse. There is no
  alias delete — Cloudflare drops the oldest of a Worker's 1,000 aliases — so nothing tears a
  preview down on close.

  **Which Worker.** `scripts/assert-preview-host.mjs` refuses an address that is not a preview of
  the Worker `wrangler.jsonc` names. ⚠ A preview host is
  `<preview>-<worker>.<subdomain>.workers.dev`, so the match **anchors the whole worker-name label
  segment at both ends**: the first label ends at `-<worker>`, and the labels after it are exactly
  the account subdomain. A bare substring, a domain suffix test, an unanchored regex, or one extra
  label on either side each let some other Worker's deploy pass for the app's and collect a green
  check that verified the wrong site. `scripts/assert-preview-host.test.ts` pins the anchor
  against the near-miss hosts, read off the configs.

  ⚠ **The playground was the clearest of those near misses before #266.** The app Worker was
  `sahajatlas` then, a **prefix** of `sahajatlas-design` (#280), so a substring match accepted the
  playground's own preview host. `sahajatlas-web` shares only the `sahajatlas-` stem with it, so
  every defect above refuses it now and its case pins the config read instead of the anchor. Read
  the near misses off the test file, never off this paragraph.

  **This is stronger than the discovery it replaced, in two ways.** Discovery (#122, #138) ranked
  candidates by provenance because a `pages.dev` label is first-come-first-served and one source
  scraped URLs out of bot comments, so any installed App's bot could aim the lane at a host
  somebody else controlled; a Workers preview host carries our own account subdomain, so that
  class is gone rather than ranked. And on **PR #135** the vendor's comment offered an older
  commit's deploy than the head — our publish step cannot name another commit's build, because it
  is the build.

### Why a red Smoke check says which kind of red (issues #132, #282)

The first invariant says what GREEN means. It says nothing about whose fault RED is, and "no
preview" is not one thing. The job's last step names the cause and the one step that can answer
it; the causes it knows, and the advice each carries, are that step's own case list.

**Three of them exit 0** — a forked pull request, a `merge_group` entry and a Dependabot run —
and each is **stated** rather than silent. Dependabot's is the one that gives something up:
`docs/rules/deployment.md` § "Deploy-side CI gates" holds what. An **unrecognised** reason takes
the loud branch, on purpose, so a future one cannot inherit the softer advice. A missing Actions
secret asks for **all five** to be entered, since the plan step gates on every one and a
half-entered set cannot reach a build whose output a spec then blames.

**The vocabulary is deliberately shorter than it was.** `pending`, `unreachable`, `absent` and
`failed` all described somebody else's build, back when the lane hunted for a Cloudflare Pages
deploy. ⚠ What the collapse must not lose is the lesson under `failed`: never send a reader to
re-run a job that will fail identically.

**That lesson has a converse.** A failure Cloudflare caused during the upload is the one publish
failure a re-run _does_ repair, and until #573 the report told the reader the opposite, so the loop
spent a `fix-ci` session on an outage no commit caused. Its annotation is **titled**
`infrastructure-failure`: the dispatcher in `sydevs/claude-workflow` classifies a red check off
that title (`ci.infraLabel`) and re-runs the job itself, up to `ceilings.ciInfraReruns` per head,
before handing it to a person. ⚠ **The title is a cross-repo spelling, and a one-sided rename is
silent** — this repo would keep emitting a title nobody classifies on, and the red would look
ordinary.

⚠ **The signatures are a list the step greps, read from the log the publish step captured.**
Each entry is recorded off a real failure, and the step's own comment holds which token to match
and why — a new signature is added there, not here. `tee` keeps the failure both in the publish
step's log and in a file the report step can grep, since a step cannot read the previous step's
log, and it is stderr rather than wrangler's own debug log because that log appends
asynchronously and ends before the error.

⚠ **The discriminator is the code, not the envelope it arrives in.** An internal error and a
credential fault come through the same well-formed API wrapper, so a signature matching that
wrapper would title every credential fault as infrastructure. A cause the list does not name
stays untitled and is treated as this repo's. `scripts/ci-workflows.test.ts` runs the step's own
shell over the recorded logs to pin the branches.

⚠ **`10013` is Cloudflare's generic "An unknown error has occurred", so it may also cover a cause
that IS this repo's.** Nothing observed separates the two, and the cost is bounded: a wrong
classification spends the re-runs `ceilings.ciInfraReruns` caps in `sydevs/claude-workflow`, after
which the check reaches a person anyway. That is the cheaper error than spending a session on
every Cloudflare blip.

Four findings from the subsystem this replaced, worth keeping so nobody re-derives them:

- **A vendor's "is building" state IS observable — and a retrospective query will tell you it is
  not**, because Cloudflare backdated `started_at` only on completion. #132 was written on that
  wrong conclusion, drawn from #124's evidence and a 230-run sweep, survived review, and only a
  live CI run caught it. To ask what an integration publishes while it works, watch a live build.
- **A Pages build here took p50 99s and max 453s**, over 86 runs from #58 to #128, its slow tail
  from queueing rather than build size. The 6-minute deadline that measurement replaced sat
  _below_ the 95th percentile, which is how #124 went red on a healthy commit. Kept as the record
  of a lane this repo no longer runs: a Workers upload is live when the command returns, and #279
  deleted the sibling project that was the second timing source.
- **A passing unit spec is not evidence that the thing it tests is reachable.** #132 spec'd a
  status its `main()` never wired up. The defect was in the wiring, which no pure test can see.
- **A check-run name identifies the integration as well as the target, and only both together
  identify a build** — the Workers and the Pages runs once differed only in their prefix (#280,
  #297). ⚠ That is why `production-smoke.yml` compares the **whole** name with `==`. The Pages
  project is gone (#283) and the Worker is `sahajatlas-web` since #266; a dashboard rename has to
  move `wrangler.jsonc`'s `name` with it.

The lane also covers `embed.js`, not only the standalone page — the embed is what a host
installs, so a deploy that breaks it while `index.html` stays healthy must not be a green check.

It also covers the `public/` files only the platform executes: `_headers` and `robots.txt`, read
on both sites. The deep-link fallback is `assets.not_found_handling` rather than a third file:
`public/_redirects` carried it until #283, and a Worker rejects its splat outright rather than
serving it (#279, #280, #283; `docs/rules/deployment.md` owns the mechanism).
Those are inert text in the repo, so no local gate can prove they work. ⚠ One claim about
`_headers` is settled locally and must not be re-litigated here: `scripts/deploy-headers.test.ts`
holds "no two rules set the same header name on paths that overlap" before a deploy, because the
smoke lane reads two URLs after one deploy and cannot be that mechanism.
`robots.smoke.test.ts` pins the #91 CORS headers against displacement by the #106 `/*` rule — a
claim about platform behaviour, asserted rather than left as a comment.

### A fresh version can 5xx for its own assets, and every read in the lane waits that out

The specs read a version uploaded seconds earlier, and that version can 5xx for files it holds
perfectly. On **PR #466** four chunks answered **500** while the rest of the deploy served
normally, and the set differed between the lane's own retries. Run #470 read `/loader.js` as 500
on all three attempts of a commit whose every other required check was green — and 11 of 12 later
reads of that same pinned preview answered 200. So this is a read of the deploy going wrong, never
the commit, and it reds a required check in the merge queue as well as on a pull request.

So a read waits a 5xx out before it reports the status, rather than leaning on the lane's
`retry: 2` — each retry reads from scratch, so all three race the same window again.
`fetchPreviewSettled` (`tests/smoke/_helpers/preview.ts`) is that read, and every read in the lane
goes through it; a thrown fetch waits with the 5xx, since one of #466's later reads was a dropped
connection. `fetchPreview` beside it is the raw read it wraps, module-private until a spec about the
first answer exports it.

⚠ **The budget is wall clock for the whole lane, not a count per read**, because the window
belongs to the deploy's age rather than to any one path. `settling()` owns it, each spec file
spends it at most once, retries included, and `vitest.smoke.config.ts` derives `testTimeout` from
it rather than restating a number. Per read the lane had no aggregate bound at all, and a slow red
reports nothing: the helper's ⚠ holds what that cost and against which job timeout. Read it
before tuning `SETTLE_BUDGET_MS`, which is now the lane's whole headroom over the measured
window.

⚠ **This costs the defect the specs exist to catch nothing**, and the reason is the second
invariant above: a path the deploy does not hold answers the SPA shell with **200 `text/html`**,
never a 5xx. Do not widen the wait to a non-5xx status: that is the half that must stay instant.

### A deployed file is not a working one — check the origins the bundle will REQUEST

Every spec above asks whether something was **deployed**. `boot-origins.smoke.test.ts` asks
whether what was deployed **points anywhere real** — a different failure, with no overlap. Every
preview once rendered a blank page while all of the above passed, because a build-time origin was
set on production and not on preview, so every locale fetch became a blocked private-network
request to the reviewer's own machine.

**It is invisible because it does not degrade — it hangs.** i18next's `init` never resolves, so
every component reading a translation suspends forever: no canvas, no content, no readiness
marker. A spec looking for missing strings would find nothing wrong, because there was no page to
look at.

So the spec reads the eager graph back off the deploy and checks the origin the app will actually
request, naming the variable rather than just the string, since "which env var produced this" is
the useful next question. ⚠ **It checked two origins until #198**; the widget no longer fetches
locale JSON at all. The failure class is unchanged — one door instead of two, and that door now
carries the copy as well as the data.

- **It is targeted, not a sweep.** A first draft flagged any private host anywhere in the graph
  and produced a false positive on a healthy deploy: react-router carries its own literal
  `http://localhost` as the `createURL` base for when there is no `window.location`.
- **Reading the string is deterministic. Dialling the origin is not.** Anyone running `pnpm dev`
  has something answering on that port, so against the very deploy that shipped this bug, fetching
  the origin passed locally and would only have failed on a runner.
- **A missing match is a failure, not an empty pass.** If an origin stops matching — a minifier
  change, a URL composed differently — the assertions would go vacuously green, the hardest kind
  of wrong to notice.

**#232 added a second entry, and it asserts PRESENCE, not reachability.** The crash-reporting
ingest host from `VITE_SENTRY_DSN` was set on neither Pages environment, so the only production
signal a widget inside other people's pages has took zero events for seven weeks. Its two caveats
live in the spec's own comment, where whoever edits it reads them.

⚠ **This still does not prove the widget renders**, and no fetch-based spec can — reading a
string back is a direct observation only because this particular defect _is_ a string in the
bundle. A failure that only appears at runtime needs a browser: the browser lane below, which
renders this commit's build. What neither lane reads is a deploy's runtime, so a render that
breaks only on the deployed origins is still found by eye.

### The PR gate can only ever read a preview (issue #244)

`ci.yml` runs on `pull_request` and `merge_group`, and what it reads is a preview it published
itself — the host guard refuses the Worker's own production host. So until #244, no job had ever
read the deploy visitors and host sites actually get.

**That gap is structural, not a coverage hole.** `VITE_*` values are inlined at build time, and
the preview's are the ones `ci.yml`'s publish step hands its own build — so the bundle the PR
gate reads can never carry the production deploy's values. (Before #282 the same gap came from
Pages building Preview and Production out of separate dashboard environments. The owner of the
values changed; the gap did not.) The `VITE_HOST` story above is that hole in one direction. A
production origin blanked by a dashboard edit is the same hole in the other, and running the PR
gate more often closes neither.

`.github/workflows/production-smoke.yml` runs these same specs against production. Six things
about it are deliberate:

- **The deploy fires it, not the clock.** What the lane reads is deployed file _content_, which
  changes only at deploy: a daily cron would re-read an unchanged artifact for one real signal per
  merge and still be up to 24 hours late, and a `push` trigger fires before the deploy exists. So
  the trigger is Cloudflare's own check run, posted when the artifact under test comes into
  existence.
- **It reads `sahajatlas.com`, the custom domain — not a vendor host, and not a URL from the
  event.** `docs/embedding.md` decides which host "production" means, and `ci-workflows.test.ts`
  pins the lane to that table's row. A custom domain and a vendor host serve one build, and
  **their headers can diverge**: `public/_headers` records #148, a cache defect that "was
  invisible on the host every check runs against". The host being a constant is also why the
  event is a clock rather than a source: a URL out of a payload would re-open #138's question —
  any installed App with `deployments: write` posts one — for a value that does not vary.
- ⚠ **#244 specified a `deployment_status` trigger, and that signal is the one this repo has
  measured as absent**: Cloudflare posts neither commit statuses nor GitHub deployments here,
  measured on PR #120 and recorded by the discovery script #282 deleted — which is why the
  evidence now lives in this file. A workflow on an event that never arrives is invisible, so the
  trigger is the check run instead, at the cost of one skipped run per check run in the repo.
- **The base URL is a bare literal, and `ci-workflows.test.ts` pins it as one.** The lane takes no
  `workflow_dispatch` input for it: that input was the one way a dispatcher could aim a green
  `Production Smoke` check at a host of their choosing. A guard still fails the job on an empty
  value, because `skipWithoutPreview` would otherwise turn one into a lane of self-skipping specs
  and a green check — the first invariant above, one level up. It shares its step with the specs,
  so no `if:` can route around it.
- **Every filter sits in the job's `if`**, so a check run for a PR or for the playground skips the
  job outright rather than reaching a step that reports green having read nothing.
  `ci-workflows.test.ts` pins the hosts it names, because a one-sided rename would leave the lane
  waiting on a check run nobody posts again.
- ⚠ **A red first read is read again `CONFIRM_DELAY` later, and only the second one counts** (#643).
  The check run fires the moment Workers Builds finishes, while the new version is still reaching
  every location — Cloudflare calls that version skew. In that window `embed.js` and the chunks it
  names can come from two versions, and a chunk only the other one holds answers the SPA shell,
  which is exactly what the chunk crawl exists to refuse: #643 read it about 25s after #628's
  build and saw three shrinking sets of chunks as `200 text/html`, green on a re-run. The wait
  lives in the workflow, not in the specs, so the PR gate — which reads a pinned version URL —
  pays nothing. A deploy truly missing a chunk is red on both reads; the job's `timeout-minutes`
  has to hold both reads and the delay, since a cancelled job files no alert.

**A red run files its own ticket, because no handler is reachable from here.** The dispatcher
maps a CI event to an open PR whose head is that commit (`sydevs/claude-workflow`), and a merge
commit on `main` has none — so a failure here produces no target, no `fix-ci` run and no ticket.
The lane's last step opens an issue instead, and three things about it are load-bearing:

- **It files as `sydevs-bot`, through `SYDEVS_BOT_PAT`.** The dispatcher's worklist labels key on
  the author, so an issue from `github-actions[bot]` would land in nobody's queue — silent from
  this side, because the issue does get filed. The PAT carries its own scopes, which is why the
  lane's `permissions:` stays `contents: read`.
- **One open alert, not one per deploy.** A production red outlives the deploy that found it: #148
  lasted days. The step finds the open alert by its `production-red` label and comments on it. The
  label is the identity on purpose — a bot-filed ticket has both its title and its body rewritten
  before a human reads it, and a label survives that. Nothing closes the alert; a human does.
- **It is gated on the smoke step, not on the job.** A checkout or install failure is not a
  production read, and a ticket claiming production is red when nothing read it is worse than no
  ticket. `ci-workflows.test.ts` pins that gate and the token, since both fail silently.

Every spec reads both hosts alike. Count the lane rather than trusting a figure, since `.each`
makes its cases and its declarations differ. **The lane is measured against the playground as
well as the app** (`PREVIEW_URL=https://design.sahajatlas.com pnpm test:smoke`, #279) to show it
is not vacuously green: 2026-11-29 at 23 cases, all 23 passed against `sahajatlas.com` and 21
failed against the playground, in 2.4s and none of them by waiting — which is the check that the
settle budget above left the instant half alone.

**On 2026-10-03 the custom domain failed two cache-header specs that `sahajatlas.pages.dev`
passed, and that split was the lane's first find** — #148, a zone-level Browser Cache TTL
overriding `public/_headers`. It is why the lane reads the custom domain and not a preview: no
vendor host could have shown it, and the fix was a dashboard setting rather than a commit.
⚠ The measurements from before the cutover were taken against `*.pages.dev` previews and a
Pages-served custom domain, so each is evidence about a **host**, not about a platform. The
preview the PR gate reads is a Worker since #282, and #283 moved `sahajatlas.com` onto a Worker
too, where the lane was re-measured clean. Whether a Workers host adds `X-Robots-Tag: noindex` of
its own accord is **still not known**: every Worker on a custom domain in this account serves our
own `/*` rule, so no host here can tell the platform from the rule. It decides whether
`robots.smoke.test.ts`'s three cases and `cache-headers.smoke.test.ts`'s `embed.js` case still
test our own `public/_headers` rule rather than a default.
Record the finding; do not weaken the specs for it — sydevs/SahajCloud#903's success list owns
the repair.

## The merge queue is the only gate that reads the tree a merge will produce (issue #375)

⚠ **`pull_request` already reads a merged tree — the trap is that it is merged against a stale
base.** GitHub sets `github.ref` to `refs/pull/<n>/merge` and `ci.yml`'s `actions/checkout`
step, which passes no `ref`, takes it, so the gate does read the head merged into `main`. But it reads
the `main` of whenever that run fired, and a base that moves afterwards fires nothing. So two
branches that are each green alone can still land a defect neither one carried.

On 2026-11-07 #369 and #370 each added the same `const` to one file six minutes apart, neither
branch holding a duplicate and the second never re-pushed. `main` stopped compiling with TS2451
for 34 minutes, and #372's queue entry is what found it.

The queue closes that window rather than narrowing it: it builds each entry against the `main` the
merge will actually land on, and serialises them, so nothing can land between the check and the
merge it green-lit.

**So `main` is protected by requiring the merge queue, not by a `push` trigger.** A `push` run
reads the breakage only after it has landed, and nothing routes it — § "A red run files its own
ticket" above. Two things hold the queue up, and each fails silently: **`ci.yml`'s `merge_group`
trigger is what lets an entry complete** (a required check that never reports leaves it queued
with no red anywhere, so `scripts/ci-workflows.test.ts` pins the `on:` keys as exactly
`pull_request` and `merge_group`), and **the queue runs exactly the checks the ruleset
requires**, so requiring the queue while requiring no check gates nothing.

⚠ **The ruleset is in Settings → Rules, not in the repo.** `gh api
repos/sydevs/SahajAtlasWeb/rulesets/<id>` reads it back, with the id from `…/rulesets`. Both reads
match the `ask` list in `.claude/settings.json`, so both prompt — an unattended run waits out its
lease instead, and filling the `observed` column is an attended step either way. Under the ruleset
covering `main`:

| setting                | to be set to                                                                     | observed 2026-12-27                                              |
| ---------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Require merge queue    | on                                                                               | on, squash, ALLGREEN                                             |
| Bypass list            | empty — a bypass is the hole this closes                                         | Organization admin, always                                       |
| Required status checks | `Lint, Typecheck & Build`, `Dependency Review / review`, `Smoke`, `Browser lane` | `Lint, Typecheck & Build`, `Dependency Review / review`, `Smoke` |

⚠ **Two rows differ from their target.** An organization admin can still merge around the queue,
and `Browser lane` blocks nothing until it is on the required list. Closing either is an attended
edit in Settings → Rules. Read the ruleset again after one, and redate this column.

The `Browser lane` job reports on every pull request and queue entry, so the check name exists to
pick; `scripts/ci-workflows.test.ts` pins it against this row, so a rename has to move both.

Both costs were measured first. A merge waits one queue run, 2m23s to 2m50s. And every merge
creates a `gh-readonly-queue/main/pr-<n>-<sha>` branch, which starts a `sahajatlas-design`
preview build: that site's Workers Builds branch rules take a literal branch name or a lone `*`
and cannot exclude the prefix (`docs/rules/deployment.md`).

## Both browser gates read the calendar date, so a check can red with nothing pushed

⚠ **The section above is not the explanation for a check green yesterday and red today.** A stale
base needs two branches; a date needs neither. The fixtures derive every date from
`DateTime.now()` — deliberately, and `src/mocks/events.ts`'s own header owns why — and the views
read the real clock through `todayISO()`, so `Browser lane` and `pnpm test:a11y` both take today's
date as an input. Ask what changed about the date before reasoning about the queue.

Two came due together at **2026-12-01 00:00 UTC** on `main`, from one month rolling over — the
calendar skeleton case in `Browser lane` and `views--calendar`'s `color-contrast` in
`pnpm test:a11y`. #574 fixed both, and its body holds the measurements.

⚠ **Its account of the accessibility half does not hold.** It recorded that November's grid
carried no day from the months either side; `monthGrid` (`lib/shape/calendar.ts`) pads every week
to seven, so November's carries trailing December days and did draw them. Why that story passed in
November is **not established** — measure rather than build on either account.

Both fixes removed a dependence rather than pinning a clock, and that is the order to try them in:
a pinned clock would cost the fixtures the clock-relative states several stories exist to show.
**A gate green on every date is a property to measure, not to assume** — which is why
`skeleton.spec.ts`'s Week rows derive their week from the clock rather than naming a date.

## The browser lane

`pnpm test:browser` builds the widget into `dist-browser/`, serves it with the same server and
host pages as `pnpm review:embed`, and drives it in Chromium. CI runs it as **`Browser lane`** on
every pull request and merge-queue entry, and it blocks: no retries, no `continue-on-error`, and
no `if:` on the job (`scripts/ci-workflows.test.ts` pins all three).
⚠ **The lane step carries one condition, the light lane's**, so a change touching only the
guides `ci.yml`'s header lists reports this check green without running a scenario. That spec
pins it as the only condition the step may carry.

The job restores Chromium from a cache it never writes. `browser-cache.yml` saves it on each push
to `main`, the one cache scope a pull request and a merge-queue run can both read; one they saved
themselves would be read by that pull request alone or by nothing. A miss costs a download, never
a failure, so dropping both halves would leave the lane as it is.

⚠ **The accessibility gate restores the same entry** (#459): it launches the same full Chromium,
through `channel: 'chromium'`, so one key serves both consumers and neither downloads the headless
shell. `scripts/ci-workflows.test.ts` pins both restore-only, and that channel against the warm
job's `--no-shell`.

⚠ **All three jobs read the version through `scripts/playwright-version.mjs`** (#462), which
refuses a pin that is not an exact version: a step output is repository text, and a newline inside
one forges further outputs on a fork's pull request.

**Each spec file in `tests/browser/` names its own scenarios, its host page and the defect it was
watched failing against** — the breadcrumbs for the shadow root (#236), the add-a-class geocoder
(#147), the loading subtitle (#494), the Week's own chrome (#576), Back at depth 0 (#89) and the
registration thank-you (#103) are in those files, beside the assertions. Read them there; an
inventory here would be a second home for a list the specs already hold.

### Why hermetic: it answers the missing-backend problem

The widget reads SahajCloud before it renders anything, so a browser check needs a backend and a
key it accepts. The seeded local backend refuses both keys in `.env.local`, a fork's CI holds no
key at all, and a run against production would test production's data rather than this commit. So
the lane brings its own backend: every SahajCloud request is answered from
`src/mocks/sahajcloud.ts`, Mapbox from a minimal style, and the review server answers `/geo.js`
with no location, so no scenario shows the nearby suggestion. That also makes the lane
deterministic, and lets a fork and a merge-queue entry run it exactly as a pull request does —
which is what lets it be a required check.

Three things hold it hermetic, in `tests/browser/fixtures.ts` and `playwright.config.ts`:

- **An auto fixture routes the whole context.** A request off the review server's origin is
  answered from a fixture or aborted, and a test that made one no fixture answered **fails at
  teardown, naming it** — measured with a request from a dedicated Web Worker too, which the
  routing reaches. A WebSocket, which no route sees, is recorded off the page's `websocket`
  event and fails it the same way. So does any uncaught error in the page.
- **`--host-resolver-rules` resolves nothing but `localhost`**, so a request that somehow
  bypassed routing fails to connect rather than reaching a real host.
- **The lane's SahajCloud origin is `https://sahajcloud.invalid`**, a name that never resolves
  (`tests/browser/lane.mjs`), and its build reads no env file and drops every `VITE_*` but the
  lane's own (`tests/browser/build.mjs`), so a developer's `.env.local` or shell — a real DSN, a
  real key — never reaches it.

### The fixtures are wire shape

`src/mocks/sahajcloud.ts` holds what SahajCloud sends over HTTP, derived from the view-model mocks
beside it, which are what a fetcher RETURNS — answering a browser with those would skip the parse
the lane exists to exercise. `src/mocks/sahajcloud.test.ts`, in the unit lane, runs every fixture
through the real fetchers and the real SDK with only `fetch` swapped for the lane's router, so a
fixture edit that breaks the lane fails in seconds there.

When the widget starts asking for something new, the lane fails naming the request. Answer it:
a SahajCloud read in `sahajcloud.ts` (and `sahajcloud.test.ts`), anything else in `fixtures.ts`. Never widen
the catch-all to let it through.

Ladle answers every story's SahajCloud reads from the same fixtures (`.ladle/backend.ts`), and
frames the same challenge page, so a fixture added for the lane also reaches the whole widget's
story. That story reads a bigger atlas on top, which the lane never does.

A spec that says a request never happens awaits `rendered` (`fixtures.ts`) first: the embed
report the first real render sends, then 500 ms with nothing in flight. The report alone is no
barrier, since a lazy import an effect starts can leave after it — measured, and it let an injected
chunk prefetch through 1 run in 20.

### The map draws for real

Mapbox GL needs WebGL2 and a runner has no GPU, so Chromium renders through SwiftShader, its
software renderer, forced with `--use-angle=swiftshader` and opted into with
`--enable-unsafe-swiftshader` (Chromium's `docs/gpu/swiftshader.md`). The full-map scenario
asserts a live WebGL2 context on the map's canvas and that the map asked for its style.

⚠ **The lane runs with motion reduced (`reducedMotion: 'reduce'`), because a CSS animation
stalls the map under SwiftShader.** Software compositing puts the skeleton's pulse and the
spinner's turn in the GPU process the map's GL calls wait on. Once #540 made those animations
run, mapbox-gl's `supported()` probe blocked the main thread for 4–5s in 14 of 30 deep-link
loads, against 0 of 30 with motion reduced. A GPU composites the same animation for nothing, so
this is the lane's cost, not a visitor's. A scenario that needs to see an animation run has to
opt back in with `page.emulateMedia`.

### A map-less embed must not download mapbox-gl

⚠ **The lane asserted the opposite until react-map-gl 8 landed (#445).** Under react-map-gl 7,
`exports-mapbox.js` ran `import('mapbox-gl')` at module load and the views shared a chunk with
it, so a `map=false` embed downloaded the 1.9 MB library and never used it. The scenario pinned
that defect so the fix would turn it red. react-map-gl 8 starts the download from the map's first
render instead (`Mapbox/map-lib.ts`), so the scenario is now an ordinary gate: no Mapbox origin
is contacted, which is `docs/embedding.md`'s promise, **and** no mapbox-gl chunk is fetched.

Nothing but the browser holds the second half. `FullInterface` imports `Map.tsx` whichever way
`hasMap` reads, so a `loadMapLib` call moved to module scope would download the library again
with every gate green.

### Which Chromium both lanes launch

`playwright.config.ts` and `scripts/check-a11y.mjs` each pass an `executablePath` from
`scripts/_chromium-executable.mjs`, so one answer serves both lanes (#557): an explicit
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` first — honoured even where it names nothing, so a wrong
value fails loudly rather than being swapped for a browser nobody asked for — then a `chromium`
**file** an image preinstalled under `PLAYWRIGHT_BROWSERS_PATH`, then Playwright's own pinned
revision, which is the branch a CI runner takes.

Until #557 there was no middle branch, and an image's own Chromium cost 22 loop sessions over
five days: Playwright hunted a revision directory, found nothing, and both lanes died before
their first scenario, each after paying for a build.

⚠ **An `executablePath` overrides `channel: 'chromium'` outright**, so what the first two branches
point at has to be the full browser rather than the headless shell beside it.

**The two branches launch different builds, and the accessibility gate's verdict does not follow
them.** Measured over two commits in one container, each audited on the image's Chrome for Testing
and on the revision Playwright's own pin downloads: all four runs agreed, and matched what CI
reported for those trees. So a cloud session and a CI runner disagreeing here differ by COMMIT,
not by browser, and a verification checklist may name the gate from either. ⚠ Compare the verdict,
never the control count: a story read before it settles contributes fewer, and one of those
commits has also measured an `unsettled` story beside its finding (#597).

### Running it locally

```bash
pnpm exec playwright install --with-deps --no-shell chromium  # the build both lanes drive
pnpm test:browser                       # build dist-browser/, then every scenario
pnpm exec playwright test               # again, without rebuilding
pnpm exec playwright test navigation    # one file; add --headed, --debug or --ui to watch it
```

Locally traces are off, and `--trace on` records one per test. The server listens on
`BROWSER_LANE_PORT` (5310 by default) and, like `pnpm review:embed`, refuses a port already in
use. ⚠ Where a `chromium` **file** already sits under `PLAYWRIGHT_BROWSERS_PATH`, the § above
launches that one and this install is inert — `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` is how you
name the one you installed instead. The install above writes `chromium-<revision>/` and no such
name, so on an ordinary machine it is the browser both lanes get.

### Debugging a failure

- **In CI**, download the `browser-lane-report` artifact, uploaded only on failure. It holds the
  HTML report (`pnpm exec playwright show-report <folder>`), each failed test's trace
  (`pnpm exec playwright show-trace <trace.zip>`) and the page's accessibility tree at the moment
  it failed.
- **`requests no fixture answered`** names a request the widget made that nothing answered —
  answer it, as above. **`uncaught errors in the page`** is a throw the widget did not catch.
- **A timeout on a busy machine is not a broken scenario.** Re-run that one alone first. No
  scenario sleeps for a fixed time, so a slow run waits longer rather than reading early. The
  lane has been measured green under `--repeat-each=2` at load average 15; re-measure after a
  large change, since nothing checks that.

## The accessibility lane needs a browser, and that is not a preference (#432)

`pnpm test:a11y` drives `build/` in Chromium at 390×844 with a coarse pointer, and asks three
things of every story: axe-core's rule set, a tap area of at least 44px **probed with
`document.elementFromPoint`**, and a keyboard walk that each stop is visible, in document order,
and paints a focus indicator.

⚠ **The Chromium it drives is the full browser**, asked for by `channel: 'chromium'` — the one
the browser lane drives, so one `main`-warmed entry serves both in CI and one install serves both
locally (#459). It drove the headless shell until then, a separate download under the same
directory. Which executable that channel resolves to: § "Which Chromium both lanes launch" above
(#557).

**The unit lane cannot host it, and measuring said so.** ⚠ The figures below were taken on the
headless shell, the build this gate drove then; what they weigh is layout against no layout, which
the Chromium build does not move. jsdom has no layout at all: a tap area cannot be measured, and
`color-contrast` resolves to nothing. Over the same stories with the same axe configuration,
counting violation NODES, **jsdom returned 31 and the browser 131** — and the browser's contrast
and label-in-name failures were not among the 31, which is the whole argument.

Seven things about it are deliberate:

- **The quiet period it waits for cannot close until the story has changed the page once.** `load`
  fires before React mounts, so a run that looked in that gap audited an empty body: the tap probe
  reached between 1 and 126 controls across runs on one unchanged tree, with axe reporting no
  violation either way — a green required check that had read nothing.
  ⚠ A story that mutates nothing is still released by the 4s cap, so the wait cannot hang the gate.
- **Nor can it close while a loading placeholder (`data-sy-loading`) is on the page, and a
  recount checks the read was whole** (#515). React holds a Suspense boundary's content back at
  least 300ms after its fallback commits (react-dom 19's `FALLBACK_THROTTLE_MS`), so a view that
  draws a skeleton first goes quiet for longer than the quiet window — 2 tab stops on one run, 12
  on the next, one build (#509). A changed recount, a control the audit never stamped, or a
  placeholder still on the page fails the story as **`unsettled`**, with no other verdict.
  ⚠ **The marker covers skeleton phases only, so do not shorten the quiet window to win time
  back.** The boot spinner, the lazy map library and a late row carry no marker: at a 50ms window,
  7 of 18 reads of those stories were partial.
  ⚠ **The window is 500ms, and the placeholder is asked for again after the wait for paint**
  (#620's red check) — the same gap read the other way round, since the widget's own boot goes
  quiet before its placeholder commits, and a CPU with more work than cores then audited the boot
  panel on every run. ⚠ **A late control the audit never stamped is a residue of this, not a
  story it covers**, so an `unsettled` verdict naming one control is not yet measured away.
- **The keyboard walk starts from an anchor it focuses at the top of the body, and an empty walk
  is a finding** (#515). `document.body.focus()` is a no-op, so the walk used to start wherever
  the page had put focus — a calendar grid focused its day cell on the audit's own stamping, and
  `views--calendar` walked 0 of its 9 stops and passed. A walk that reaches none of a story's
  stops now fails as `keyboard-walk`; a roving-tabindex group still ends one short legitimately.
- **It reads a BUILD, never `ladle serve`.** The dev server compiles a story when it is opened,
  so a story that failed to build would pass by never having been built. `--origin
http://localhost:61000` points it at the dev server anyway, for the local fix loop only.
- **It is a step in CI's existing `gate` job, not a job of its own.** The ruleset requires that
  job's check by name, so a step blocks a merge on the day it lands; a new job would report a
  check nothing requires until somebody edits the ruleset in a browser.
- **The tap floor is probed, not read off a class list**, because the widget's small controls
  keep their drawn size and grow an invisible 44px area — only a hit test tells a 32px control
  carrying `touch-target` from a 44px one under an overlay. `spanFrom` walks outward from the
  centre and stops at the first miss on each side, so a control crowded on one side reports the
  room it has rather than two patches.
  ⚠ **The centre it walks out from is the control's own rect, and the area it measures is the
  `::after` around it.** The two part company by a fraction of a pixel, so the window reaches a
  whole tap area either side rather than half of one, which would report 43 for an area that is
  exactly 44px.
  ⚠ A control the page has no room to centre has the point that **ends** a run off the viewport,
  so the floor does not apply to it: each one is **named** in the report and raises a warning
  annotation, and none fails the gate — failing would red a required check for where a control
  sat rather than for how big it is.
- **`region` and `landmark-unique` are off**, and `scripts/check-a11y.mjs` says why: both would
  report the story page rather than the widget. Everything axe enables by default stays on, and
  each tap exemption carries a reason, pinned as a closed list by `scripts/check-a11y.test.ts`.
  ⚠ **axe ships `target-size`, one of the handful it leaves disabled itself, and this gate does
  not turn it on.** The rule measures `getBoundingClientRect`, which cannot see the
  absolutely-positioned `::after` the `touch-target` utility draws, so it would fail every control
  the widget deliberately leaves small while passing a 44px control an overlay covers. Do not read
  "everything else is on" as a claim that no axe rule was left out.

⚠ **The gate's own arithmetic is in the unit lane** (`scripts/check-a11y.test.ts`). Only the
browser half needs a browser.

## Checking the widget on a live host site

Driving a real host page by hand, never a lane: the browser lane answers every request from a
fixture.

- **Wix serves its desktop layout to a desktop browser made narrow.** Open a mobile context
  (`isMobile`, `hasTouch`, an iPhone user agent) to see the page a phone gets. The
  `pnpm review:embed` pages have no viewport meta, so give those a plain 390px viewport instead.
- **Wix hides an `<h1>` with `visibility: hidden`**, and paints a section's background in a sibling
  element, not an ancestor.
- **`wemeditate.com/map` routes by path**, so a deep link there is `/map/ca/ontario/…`, not `?atlas=`.

## Decision: node-only (no jsdom / Testing Library)

This mirrors WeMeditateWeb. The unit lane runs in the `node` environment by default, with **no
`@testing-library/react`**. It covers:

- **Logic and contracts** — schemas, stores, config, and the fetchers' zod parsing.
- **Presentational components** — assert the SSR output with `renderToStaticMarkup`. Hover,
  portals, focus, and map interaction belong in Ladle or the browser lane, not here.

### The jsdom exception (issue #89)

`jsdom` **is** a devDependency, pinned to the `27.x` line. The lane's default environment stays
`node` regardless.

⚠ **The argument that held that pin no longer bites, and the pin is now unexamined rather than
justified** (#593, #624). What blocked jsdom 30 was this repo's own `engines.node` leaving its
upper half open-ended, which admitted an engine jsdom 30 refuses. #624 raised that declaration to
payload's own range, bounded per line, and `semver.subset` now puts it wholly inside jsdom 30's —
measured, where the old one fell outside. The lower bound stopped being the argument when #593
raised the floor. **So nothing here now refuses jsdom 30.** Whether to take it is a separate call
on its own evidence, and this paragraph is no longer a reason to decline.

A spec opts in per file with a `// @vitest-environment jsdom` docblock on line 1, keeping the fast
path fast. ⚠ **Re-measure before quoting either half of this trade — nothing checks these two
numbers.** Measured at 115 node-only files and 25 jsdom ones: **~20s**, and **~15s** on top. The
per-file opt-in is what keeps the first number from becoming the second. **Neither half is the
per-edit cost** — the hook runs a slice, against the budget at the end of this file.

**Reach for jsdom only when the behaviour is a re-render SSR markup cannot express, an agreement
with a router or DOM API a pure test can only assume, or a library whose whole job IS the DOM.**
These are the reference cases — the shapes of argument that qualify. The lane carries a few
more, opted in the same way (`grep -rl '@vitest-environment jsdom' src/`); this list said
"seven" while there were sixteen, so it is a set of precedents rather than a census.

Each spec's own header says what its DOM buys.

- `src/lib/shape/routing.router.test.tsx` — **an agreement with a foreign API** (#154), and the
  cautionary tale for the rule above: a pure spec covered the mount decision exhaustively and
  still missed that **react-router wrote `#/!/gb/london`, not `#!/gb/london`** — it normalised the
  basename. When a helper feeds a third-party API, assert the round trip against that API.
- `EventDetails/sanitize.test.ts` and `LivePreviewController.transport.test.tsx` (#163) — **a
  library whose job IS the DOM.** DOMPurify parses a real document and the live-preview library
  IS a `window` listener over a component that renders `null`, so neither has a pure half to
  extract; the CMS-prose allowlist the first asserts was silently dead while `USE_PROFILES` sat
  beside it (#101).
- `ReportIssueForm/ReportIssueForm.submit.test.tsx` — the thank-you screen appears only for a
  RESOLVED post (#103). The SSR sibling reaches that screen through a story prop instead, which
  short-circuits the check — **a spec that can only reach a state through the door the story uses
  is not covering the state, it is covering the door.**
- `reset-boundary.test.tsx`, `InlineEmbedView/host-page.test.tsx`, `lib/overlay.test.ts` (#161)
  and `live-preview/boot.test.ts` — **a re-render or a document mutation SSR markup cannot
  express.** Each has no pure half left, and jsdom's missing layout is what their stubs work
  around.

### Wait out Radix's focus restore, and assert the focus call rather than where focus ends up (#432, #475)

Radix's `FocusScope` dispatches its unmount auto-focus from a `setTimeout(…, 0)`
(`@radix-ui/react-focus-scope`), and nothing makes that timer run before the `act()` that closed
the dialog returns. ⚠ **`act` is not microtasks-only** — its async form yields through
`enqueueTask`, which is `setImmediate` under Node — so a pending 0 ms timer sometimes runs
inside it and sometimes does not. A spec asserting straight after the close therefore reads its
focus trace before anything was asked for, at random, and fails `expected undefined`. Measured
on `Modal.focus.test.tsx`: three cases in one file failed 5 runs in 15, and 0 in 20 once
`close()` waits the timer out.

⚠ **Wait for the timer after the closing `act` returns, never inside it.** The cleanup that
queues Radix's timer runs during that `act`, so a wait queued in the same scope is the earlier
of the two timers and fires first: measured 7 failures in 20, worse than no wait at all.
`vi.waitFor` around the assertion is the other correct shape, at a 50 ms poll interval per case.

⚠ **It is a scheduling race, not a slow read, so flushing microtasks harder makes it worse** —
an extra `act` flush after the close once took it from one in six to one in four. Waiting for
`activeElement` to stop changing does not fix it either: it comes to rest on the wrong element.

⚠ **One dialog per jsdom file is not the rule.** It was this race, read as a sibling case's
teardown, until #475.

What a dialog atom owns is **asking** for focus back, so each case spies on
`HTMLElement.prototype.focus` and asserts the last element the close path asked for. Where focus
ends up afterwards is a browser's question, which `pnpm test:a11y` answers.

### A CLOSED portal renders nothing under SSR — an "absence" assertion proves nothing

This app is portal-dense — every vaul drawer, every Radix overlay, the inline embed's expanded
dialog — and the node lane relates to them in two opposite ways, depending on one bit:

| under `renderToStaticMarkup`       | what happens                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **closed** portal (`open={false}`) | Radix wraps the child in `<Presence>`, so `createPortal` never runs. Nothing renders, nothing throws. |
| **open** portal                    | React **throws** — _"Portals are not currently supported by the server renderer."_                    |

So the trap is narrow: an **absence** assertion about a closed portal's contents passes for a
reason that has nothing to do with the property under test. Issue #161 wrote exactly that spec,
watched it pass, and it kept passing with the regression reintroduced, because there was never
any markup for `not.toContain` to find. A closed-portal absence needs a DOM, or the browser
lane.

⚠ **Do not over-generalize this into "the node lane can never assert a portal."** It does so
loudly: a portal that renders when it should not makes SSR **throw** rather than pass quietly.
That asymmetry is the useful part — the node lane is blind to a closed portal and deafening about
an open one.

### A regression spec is not finished until it has FAILED

Write the spec, then reintroduce the defect and watch it go red, then restore. A green new test
proves nothing on its own — twice in the #161 session, a freshly written spec passed against the
very bug it was written for.

**This applies to any new assertion, not only regression specs** — #165 is why: three specs
written for a brand-new feature were vacuous, because the rule was read as covering regressions
only.

⚠ **`read() ?? fallback` is the local shape of this trap.** The history and the loader are full
of it, so a spec asserting the same value it passed as the fallback proves nothing — it passes
even if the code under test returns `undefined`. Pass a distinguishable fallback (`'/fallback'`),
as the query suite does and the path suite once did not.

Reintroduce the defect **at the site that actually caused it**. A second miss came from flipping
a nearby gate that Radix already made unreachable while the dialog was closed — a simulation that
could not fail, so it checked nothing.

Use `createRoot` and React's exported `act` — **don't** add Testing Library for it. Prefer
extracting the pure part first, as `reset-boundary`'s companion `listResetKey`
(`src/lib/shape/path.ts`) does. Extracting first is still right; it just is not enough on its own
when the pure part encodes a foreign contract.

### A spec that fails on your laptop alone may be your Node

`.node-version` pins what CI runs. A newer Node carries a newer ICU, which formats some dates
differently: on Node 26 the `regionalLocale` spec in `src/lib/time.test.ts` fails its `en-AU`
assertion (`Fri 13 Nov` for `Fri, 13 Nov`) whatever the branch does. Run it under the pinned release
before you read it as a regression, and never change the spec to match your own:
`pnpm dlx node@$(cat .node-version) node_modules/vitest/vitest.mjs run src/lib/time.test.ts`.
An install that then stops at `ERR_PNPM_UNSUPPORTED_ENGINE` is `engine-strict` refusing that Node
(`AGENTS.md` § Overall instructions).

## Conventions

- **Co-locate** specs next to the code they cover: `Foo.tsx` → `Foo.test.tsx`, `store.ts` →
  `store.test.ts`. Smoke and browser-lane specs are the only ones under `tests/`.
- **Import explicitly** from `vitest` (`import { describe, it, expect, vi }`), and use `it` in
  the unit lane (smoke specs keep `test` / `test.skipIf`). `globals: true` is set, but explicit
  imports keep the files honest under the type-checker.
- **Fixtures**: reuse the schema-typed Ladle mocks (`src/mocks/`) and inline small factory
  objects in the spec. Do not add a `tests/fixtures/` dump — keep fixtures next to the assertions
  that use them. The browser lane's SahajCloud responses are the one wire-shape set, in
  `src/mocks/sahajcloud.ts`, derived from those mocks.
- **Mock at the boundary** with `vi.mock` + `vi.hoisted` (see `src/config/api/fetch.test.ts`):
  mock `@payloadcms/sdk` and `@/config/i18n`, not our own logic. Do not test Radix, react-map-gl,
  or library internals — only _our_ contracts.

### A spec that inventories `src/` walks it through `src/test-support/` (issue #286)

A dozen specs assert that some list of call sites in `src/` is CLOSED. Most rolled their own
`readdirSync`, in three shapes that were not interchangeable, so the next would inherit whichever
one its author copied. `sourceFiles()` (`src/test-support/source-tree.ts`) is the one walk now,
with the readers and `parseSource` beside it.

**A spec reading one file or two goes through `readRepoSource`
(`src/test-support/repo-source.ts`), whatever directory it sits in** (#302, #289). Reaching a
path the walk could serve is no reason to hand-roll a root: the walk is what marks a walker, and
that is a per-edit cost, not a question of where the file lives.

**`pnpm lint` refuses the hand-rolled forms**: a `readdirSync` import,
`new URL(…, import.meta.url)`, and in a spec `fileURLToPath(import.meta.url)`. `eslint.config.js`
holds each ban's scope and its why. ⚠ **Bare `import.meta.url` is left alone and stays a `file:`
URL** — measured — so the ban is on the one expression, not the property. Each ban is on a shape,
so a spec resolving into `node_modules`, and one that needs a directory rather than text, are
left alone under a disable. **No ban reaches a cwd-relative `readFileSync('src/App.tsx', 'utf8')`**,
the third shape `brand.test.ts` carried until #289 — it works only while vitest runs from the
repo root, and nothing but review catches it.

`repo-source.ts` is the lower-level of the two, and a separate module because importing
`source-tree.ts` walks `src/` at module scope: a spec reading one file would pay a recursive
`readdirSync` of the whole tree for nothing.
⚠ **The walker mark itself costs no selection**: since #293 `selectFrom` no longer adds
the walkers to every edit, but it still selects one that names the edited module, so a walker runs
per edit like any other spec. `lane.walkers` is a register, read only by the closed-list pin.

⚠ **The scopes did not merge, and must not** — the specs cover seven different file sets, and
`source-tree.ts`'s own docblock owns that rule. Each passes its own `sourceFiles({…})`
options, and `source-tree.test.ts` pins every option as biting in both directions, because a scope
that silently stopped matching would make every closed list pass by vacuum.

**This is one walk implementation, not fewer walks.** Vitest gives each spec file its own module
registry, so the memos are per-file and the tree is still read once per spec — do not expect a
faster lane from it, and do not "fix" the memos to chase one. The lane's cost is #285.

## The edit-loop hook

A PostToolUse hook (`.claude/hooks/unit-test.mjs`) runs after editing a source file in either
directory the lane collects from — `src/**/*.{ts,tsx}` or `scripts/**/*.{mjs,ts}` — and reports
failures as non-blocking context. No hook type-checks an edit; run `pnpm typecheck` yourself.

⚠ **The repository root is not swept, so a lane source sitting there is named one by one**
(`ROOT_SOURCES`). `eslint.config.js` is the only such file today, and it ran no spec per edit
until it was listed — the spec written to guard it is in `scripts/`, so the ban it pins went
unchecked in the inner loop while reading as covered.

### The per-edit budget is 12 seconds on 4 cores (issue #285)

That is the hook's whole command, wall clock, not the lane. The slowest edit in the tree has sat
at about half the bound in every re-measurement, on 4 cores and on 11, as the widest selection
grew, while a source no spec names costs almost nothing. Time the hook rather than quoting a
figure: the width ceiling below is the narrower constraint of the two — a slot is spent long
before a second is.
⚠ **That near-zero class is smaller than #289 found it**: a view selected nothing until a spec
named it as a quoted path. A quoted literal buys selection, and selection is what the budget is
spent on.
Re-measure by timing the hook itself, since the command it builds is the thing under budget:

```bash
echo "{\"tool_input\":{\"file_path\":\"$PWD/src/config/i18n.ts\"}}" > /tmp/edit.json
time CLAUDE_PROJECT_DIR=$PWD node .claude/hooks/unit-test.mjs < /tmp/edit.json
```

**The hook ran the whole lane until #285**, and reports non-blocking context, so a slower lane
breaks no gate and shows up only as latency on every edit — which is why the bound is a stated
number rather than a feeling.

`scripts/select-unit-specs.mjs` picks what one edit can break, from two sources that each reach a
coupling the other cannot: the stem's **co-located** siblings, and any spec **referencing** the
module. The second **resolves** every quoted specifier rather than matching the module's name,
because one module is addressed three ways — an alias, a relative path, or a quoted
repo-relative one — and a name match misses two of them. A `patches/*.patch` is reached by the
last form alone — ⚠ but the pins there read the INSTALLED package, which an edit to the patch
reaches only at the next `pnpm install`. `eslint.config.js` is reached that way too: its spec
drives ESLint over the file rather than importing it, so it names the path in `overrideConfigFile`.

**A third source selected the tree-walking specs until #293, and it was the whole floor**, since
a spec that enumerates the tree (#286) names nothing that can select it. `readLane` still reports
the set as a closed list. The hook needed no edit to stop running it: it exits before spawning
vitest on an empty selection, which is what kept the change out of `.claude/`, a protected path no
unattended run can write. A separate vitest project for the inventories, which #293 was filed
with, was rejected on that: a config split and a `.claude/` edit for the same saving.

⚠ **What that gives up is per-edit immediacy, and it applies to every edit, not to a subset.** No
edit runs an inventory now, so an unregistered viewport read, JSX anchor, Radix popper, SahajCloud
read or `t()` key draws no immediate signal wherever it is added. The inventory that refuses the
change still goes red in the lean gate and in CI, so the break surfaces in the same session: the
lane covers it, the inner loop no longer does.

⚠ **The selection does not reach a spec coupled through a second module**: editing `geo.ts` runs
`geo.test.ts`, never `camera.test.ts`. `vitest related` does reach that one, and measured **26s**
for one module because the module graph here is too connected to select from. The full lane still
runs in the lean gate (`.claude/skills/pr-prep/check.sh`) and in CI, so this narrows the inner
loop, not the gate.

**What holds the budget is the selection's width, and `scripts/select-unit-specs.test.ts` pins
that**: the widest edit in the tree, exhaustively through the real composition, at 31 against a
ceiling of 31. There is no headroom, so the next spec the widest edit selects trips it, and the
answer is to time the hook and ratchet, never to drop a spec. ⚠ **A spec reading a repo file is
not that spec**, and this file said it was until #624. The widest edit is
`src/hooks/use-locale.ts`; `src/test-support/repo-source.ts`, which every `readRepoSource`
adopter names, sits at 27 and its selection is **disjoint** from the widest edit's, so an adopter
grows the reader's width and leaves the ceiling untouched.
⚠ **The reader's 27 is the figure that rots**, since it grows per adopter and nothing asserts
it — #677 took it from 26, and the two adopters before that went unrecorded; the pin holds the 31.
⚠ **Two PRs can trip it without either one doing so alone**: #322 and #324 each took a slot and
the pin went red on the merge rather than on either branch, as #556 and #555 did
again, and as #318's add-a-class specs did a third time. The other ratchets are #328, #17, #572,
#615, #601 and the language menu's spec. ⚠ Width is not time, and which spec is slower has flipped across machines, so
width bounds the slice, never the time, and a jump in either is a re-measure of both. The pin also
covers each of the three specifier forms, end to end against this tree; the tree-walking set as a
closed list and its absence from the selection; and `vitest.config.ts`'s own `include`, so a spec
in a new location fails here rather than quietly going uncovered per edit. ⚠ A walker is found by
importing `src/test-support/source-tree.ts` or by an enumerating call, so one that reaches the
tree through some _other_ helper is still invisible to that pin. The times above are unchecked,
like every other measurement in this file; the 31 is not — the pin asserts it.
