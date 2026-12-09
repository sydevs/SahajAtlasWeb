---
description: Deploy topology (Cloudflare Workers), the `public/` deploy files, the source-map policy, version skew and the asset carry, the deploy-side CI gates, and the rollback runbook.
paths:
  - 'public/_headers'
  - 'public/_redirects'
  - 'public/robots.txt'
  - 'wrangler*.jsonc'
  - 'vite.config.ts'
  - 'scripts/_wrangler-config.mjs'
  - 'scripts/carry-release-assets.mjs'
  - 'scripts/carry-release-assets.test.ts'
  - 'scripts/assert-no-sourcemaps.mjs'
  - 'scripts/assert-no-sourcemaps.test.ts'
  - 'scripts/deploy-headers.test.ts'
  - 'scripts/wrangler-config.test.ts'
  - '.github/workflows/*.yml'
  - '.github/dependabot.yml'
---

# Deployment

**This is the one place the deploy topology is written down.** Everything else that mentions it
points here. Two Cloudflare sites deploy from this repo, both on **Workers static assets**. The
move ran one site at a time, and the app's own cutover was split from building it (#266, #279,
#280, #283):

- **`sahajatlas-web`, the app** — from `wrangler.jsonc`, pointed at `dist/`, which
  `pnpm build:worker` fills, plus one small script, `worker/index.ts`, that serves `/geo.js`: the
  visitor's approximate location from `request.cf`, as a module (`worker/geo.mjs`). The loader
  imports it beside the widget and waits for it before booting (at most `GEO_WAIT_MS`, 1.5s), and
  the standalone page does the same from `main.tsx`, so the location is there at the first render. `run_worker_first`
  names only `/geo.js`, so every other file is a static asset and never runs the script; its
  cost is one Workers request per embed load — about 1,800 a week in 2026-11, against the 10
  million a month Workers Paid includes. A failure there costs the location, never the embed:
  the widget boots without it.
  ⚠ **On the Free plan a `run_worker_first` path answers 429 once the daily limit is spent**,
  rather than falling back to the asset.
  ⚠ **`public/_headers` does not reach a response the script builds**, so it sets the `/*`
  rule's CORS and `noindex` itself — without CORS a host page's import of the module fails —
  and `private, max-age=0, no-store`, since the module is per visitor.
  Served at `sahajatlas.com` as a Workers Custom Domain and at its own `workers.dev` host. Workers Builds holds the build command and the trigger's variables and
  branch rules **per trigger**, not per project — which is what `docs/environment.md` works out
  for each variable. Its one trigger builds `main` alone; PR previews come from `ci.yml`'s own
  `versions upload`, never from Workers Builds (#282).
  ⚠ **The Worker was named `sahajatlas` until 2026-11-01**, and `wrangler.jsonc`'s `name` must
  follow any dashboard rename: the PR preview uploads by that name, and the production lane
  waits on the check run that carries it (#266).
  ⚠ **`sahajatlas.pages.dev` is gone, not redirected.** The `sahajatlas` Pages project was
  deleted on 2026-10-30 (#283), so the route back is a Pages project built from scratch, and
  Cloudflare reserves no released `pages.dev` name — the host is first-come-first-served for
  anyone.
- **`sahajatlas-design`** — the Ladle component playground, on **Workers static assets**.
  Builds with `pnpm ladle:build` into `build/`, served at `design.sahajatlas.com`.
  `wrangler.design.jsonc` in the repo root is its config: assets-only (no `main`, unlike the app),
  `not_found_handling: "single-page-application"`, previews on. Workers Builds holds the
  build command and the trigger's branch and path rules.
  The Workers build image honours `.node-version` and `packageManager`: the first build
  (2026-10-13) reported the two this repo pinned that day, `nodejs@22.17.0, pnpm@9.15.0`,
  though its own defaults are newer.
  ⚠ **The image preinstalls one release per Node line** — `22.23.4` and `24.22.1`, its default,
  read 2026-12-03 — and fetches any other `.node-version` names. `.node-version` held the
  preinstalled `22.23.4` for that reason (#593), so a bump wants that list re-read first.
  ⚠ **#624 traded that away, and the list has NOT been re-read since.** `payload@3.94.2` needs
  `^22.23.5 || ^24.22.3 || >=26.13.1`, and `.npmrc`'s `engine-strict` fails an install rather
  than warning, so `22.23.4` stopped being installable at all: `.node-version` is `22.23.5`, a
  release the image above fetches. Both costs are unmeasured — the fetch this pin existed to
  avoid, and whether a newer image now preinstalls `22.23.5`. ⚠ The image's **default**,
  `24.22.1`, is also a release the tree refuses, so a build path that falls back to it fails its
  install instead of warning. Re-read the preinstalled list when something next touches this,
  and date it.
  ⚠ **Its branch rules take only a literal branch name or a lone `*`.** The API refuses
  `gh-readonly-queue/*` and `mockup/*` with `12002 Invalid request body`, although the docs
  show prefix wildcards — so merge-queue and mockup branches do start preview builds here, which
  the Pages app's own rules had excluded while it existed (#266).
  ⚠ **`pnpm ladle:build` starts with `SWC_NATIVE_BINDING_CACHE_SKIP_SECURITY_CHECK=${WORKERS_CI:+1}`.
  Without it, no `@swc/core` past 1.16.11 builds here.** Ladle compiles through SWC. From 1.16.12
  SWC's addon ships compressed and unpacks itself into a cache directory. It refuses any directory
  whose ancestors another user can write without a sticky bit. Since 2026-11-13 the Workers build
  image fails that rule for both `~/.cache` and `/tmp`, so every playground build died with
  `ERR_SWC_NATIVE_CACHE` before Ladle ran (#401). `SWC_NATIVE_BINDING_CACHE=/tmp/…` did not help,
  because `/tmp` is refused too (#405). Route A from #405, a cache root inside the checkout, was
  never measured: `~/.cache`'s refusal puts the offending ancestor at or above `$HOME`, which a
  checkout under `$HOME` inherits. The prefix turns off that one ancestor check, and the addon's
  integrity check stays on. It does so only where `WORKERS_CI` is set, which Workers Builds
  injects and nothing else does, so the check stays on locally and in CI. It has to be a
  script prefix: Ladle loads SWC when it starts, before it reads `.ladle/config.mjs`. GitHub's
  runners and macOS both pass the check, so `scripts/wrangler-config.test.ts` pins the prefix.
  WeMeditateWeb's playground resolves the same `@swc/core` and takes the same prefix in
  sydevs/WeMeditateWeb#236. Only the playground loads SWC — `vite.config.ts` compiles the app
  through `@vitejs/plugin-react` — so no `sahajatlas-web` deploy rides on this.

Two deploy files live in `public/`, copied into both build outputs, and both govern both sites:

- **`_headers`** — one site-wide `/*` rule carrying CORS (#91: a font always fetches in CORS
  mode) and `X-Robots-Tag: noindex` (#106), plus `Cache-Control` on `/assets/*`, on the country-flag
  `/flags/*` (built from the pinned `circle-flags` package by `scripts/circle-flags.mjs`), and on the three unhashed entry files (#148). The `/locales/*` rule went with the
  bundles in #198. ⚠ **`/flags/*` takes a month, not `/assets/*`'s immutable year**: a flag SVG
  carries no content hash, so a flag from a bumped `circle-flags` version ships under the same URL and an immutable
  response could never be replaced.
  ⚠ **No two rules may set the same header name on paths that overlap** — the platform applies
  every matching rule and comma-joins a repeated value, so two would serve `<value>, <value>`.
  `scripts/deploy-headers.test.ts` holds this before a deploy, and it is why CORS lives in one
  rule only (#279). ⚠ **Workers static assets add no CORS of their own**, so since #283 this rule
  is the only source of `Access-Control-Allow-Origin` either site serves. Pages used to add it to
  every asset by itself, which is why the requirement was never left resting on a platform
  default.
- **`robots.txt`** — `Disallow: /`, with an allow-group for link-preview scrapers (#106).
  WeMeditate and the other embedding sites own search, and this build's canonicals point
  there. Read this file before you change either of the two.

**The deep-link fallback is `assets.not_found_handling`, not a file.** The standalone
`BrowserRouter` build needs one — `/search` and `/gb/london` are real paths — while the
embeddable widget routes off a query parameter on the host's page and needs none.
`public/_redirects` (`/* /index.html 200`) carried it for the Pages app until #283 deleted the
file, and then the Pages project itself, as above.
⚠ **Workers static assets do read `_redirects`, and reject that splat** as an infinite loop
(API code 100324), failing the whole deploy — and `pnpm check:wrangler` cannot catch it, since
the dry run never reaches the API. So `pnpm build:worker` and `pnpm ladle:build` each still end
in an `rm -f <dir>/_redirects`: dormant guards against the file returning. #252 planned to bring
it back with a `/map  /  301` rule, which a Worker accepts, then withdrew that step and closed —
the legacy forward already drops `/map`, so no ticket plans the file today. ⚠ **Whichever one
does has to make that guard selective**, or it deletes the rule along with the splat it is there
for — which is why
`scripts/wrangler-config.test.ts` fails the moment the file returns, rather than leaving the
narrowing to this paragraph. `pnpm build:worker`, not `pnpm build`, is the Workers Builds build
command for the app (#280); that same spec pins both pairings, since nothing else reads them.

**`public/` is copied into both build outputs** — `dist/` from `pnpm build` and `build/`
from `pnpm ladle:build` — so both files govern both Workers. That is
intentional: a component playground is no more a search surface than the app is. Do not
edit either file "for the app" only — an edit has to hold on both sites. Ladle
generates its own `index.html`, so our
`<meta robots>` tag never reaches the playground — the header covers it there instead.

**Source maps are uploaded, then deleted — never deployed** (#130). The site-wide CORS rule
above is why, together with `/assets/*`'s one-year immutable cache: CORS-open plus that cache
would publish this repo's source irrevocably, from a page we don't own, if a `.map` file ever
shipped. So
`build.sourcemap` and `@sentry/vite-plugin` are both gated on `SENTRY_AUTH_TOKEN` — with
no token, a build writes no maps at all (every local build, CI run, and fork build).
`pnpm build` ends in `pnpm assert:maps` (`scripts/assert-no-sourcemaps.mjs`), a guarantee
rather than an intention. It fails on any surviving `.map` file, and on any
`sourceMappingURL` comment, since `sourcemap: 'inline'` would embed every source in the
shipped JS while leaving no `.map` file behind.

Three facts to remember:

- **An upload failure is deliberately non-fatal.** A telemetry outage must never block a
  bug fix, so a green deploy alone does not prove the maps got there — only `assert:maps`
  and the build log do. Deletion runs in `writeBundle`'s `finally` block, the one path a
  map could reach the output by, and the gate closes it.
- **`pnpm size` measures under production**, because the Sentry plugin's per-chunk
  debug-ID snippet needs credentials no build outside the deploy holds. The gate adds that
  gap back and judges the sum, so its verdict is about the shipped payload. The gap is
  per-graph; the measurements and the rule they set for a budget are in
  `scripts/AGENTS.md`.
- **A credentialed build still runs in CI, offline.** The "Source-map upload chain
  (offline dry run)" step in `ci.yml` builds with a dummy token against a closed port, so
  emission, the non-fatal handler, deletion, and the gate are all proven on a runner
  first.

The Sentry variables are dashboard-only, and owed to **each** target that builds the app. The
runbook is in `docs/environment.md`.

## Deploy-side CI gates

Two of the five CI gates that exist because each one once missed something, unnoticed (#99).
Each is built so passing proves something real:

- **Dependency Review** (shared from `sydevs/claude-workflow`) fails only when a PR _adds_
  a dependency with a high or critical runtime advisory. An advisory against a dependency
  already on `main` never blocks a PR: the loop's daily Dependabot check fires `audit-deps`
  to fix it. The full-lockfile `pnpm audit:check` gate it replaced failed four unrelated
  PRs at once when a new advisory landed on `main` (#233, #237, #243, #248).
- **`pnpm check:wrangler`** (`wrangler deploy --dry-run`) reads `wrangler.jsonc` and
  `wrangler.design.jsonc`, which nothing else in this repo deploys from — Workers Builds holds
  the dashboard's copy of each path. So a rename, a typo, or an `assets.directory` that drifts
  from what `pnpm build` or `ladle:build` writes would surface only in a Cloudflare build log,
  on `main` (#279, #280). It is also what makes the pinned `wrangler` devDependency
  load-bearing rather than autocomplete.
  ⚠ **Each half fails unless its output directory already exists** — `dist/` for the app,
  `build/` for the playground — because the dry run checks the assets directory, which is the
  drift case worth catching. Run `pnpm build` and `pnpm ladle:build` first; cold, the failure
  names a missing directory and reads like a broken gate.
  `scripts/wrangler-config.test.ts` pins which configs the gate names, since a script that
  dry-runs one of them exits 0.

**Every third-party action this repo's workflows name is pinned by commit SHA**, with its
version in a comment on the same line, and `scripts/ci-workflows.test.ts` fails on a tag in any
workflow here. `.github/dependabot.yml` is what moves a pin: weekly, GitHub Actions only, one pull
request per action titled `ci: bump …`, which rewrites the SHA and that comment together. The two
`sydevs/claude-workflow` workflows follow `@main` on purpose and are exempt from both.
⚠ **Those two run third-party actions of their own, by tag**, and one of them is called with
`secrets: inherit`. A moved
tag there runs in this repo's CI while the pin spec stays green. Pinning them is a change in
sydevs/claude-workflow.
⚠ **A run Dependabot triggers reads Dependabot secrets, never Actions secrets.** With the secrets
the Smoke job gates on entered under Actions alone, each of those pull requests publishes no
preview and Smoke skips quietly, with `dependabot` as its stated reason — the advice for a missing
Actions secret would be false there. That skip is safe only while `.github/dependabot.yml` stays
`github-actions` only, so no **version** update from it can change the deployed bundle, and
`scripts/ci-workflows.test.ts` pins that rather than trusting the comment beside it. Entering the
five as Dependabot secrets is still a decision rather than a chore: the bumped action
then runs in a job holding the Cloudflare token before anyone has read the bump.
⚠ **That premise covers version updates only, and `dependabot.yml` is not what decides the rest.**
Dependabot **security** updates are a repository setting: with them on, an alert against a runtime
npm dependency opens a `pnpm-lock.yaml` pull request with no entry in that file, which **does**
change the deployed bundle and now takes the quiet skip. The loop's own `audit-deps` fixes a
vulnerability on a `claude/fix-deps-` branch instead.
⚠ **A `wrangler` bump moves what the preview publish reads.** Since #575 `ci.yml`'s publish step
runs `pnpm exec wrangler versions upload` itself — no `cloudflare/wrangler-action` — and takes both
preview addresses off the lines wrangler prints, while the report step greps that step's captured
log for the signatures that mean Cloudflare failed the upload from its own side. A green `Smoke`
check proves the two address lines on every full-lane pull request. It proves nothing about those
signatures, which only a live failure prints, so `scripts/ci-workflows.test.ts` reds a bump instead
and the recorded failure logs are re-recorded against the new version.

## Version skew: each release carries the one before it

**A Workers version serves only its own static assets.** A host page that was open when a deploy
landed still runs the old `embed.js`, so every lazy chunk it asks for afterwards — the calendar,
the event details, registration, share, the map library — names a hash the new version does not
hold. `assets.not_found_handling` answers the SPA shell, the import fails, and that part of the
widget shows its error panel until the visitor reloads. `main` deploys several times a day, so
any page open across one of those deploys was exposed. Cloudflare calls this version skew and
documents the fix for every static-assets site:
https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/

`scripts/carry-release-assets.mjs` is that fix, and five things about it are deliberate:

- **`pnpm build:worker` runs it, and `pnpm build` does not.** `pnpm size`, `pnpm assert:maps` and
  `pnpm check:wrangler` each read `dist/`, and each must keep reading this commit's own output
  rather than a mixture of releases. `ci.yml`'s gate job builds with `pnpm build`; its preview
  job builds with `pnpm build:worker`, so every pull request runs the carry against production.
- **`/release-assets.json` is the handover**, at the output root, listing every `/assets/*` path
  the version serves with the date of the newest release that emitted it. The next build reads it
  off the deploy to decide what to carry, so `public/_headers` gives it
  `max-age=0, must-revalidate`; under `/assets/*` it would be immutable for a year.
  ⚠ **The date is not when a file FIRST shipped.** A chunk's hash is stable while its content is,
  so a vendor chunk can sit in the output for months — and a first-shipped date would put it
  outside the window on the one release a page open across the deploy needs it for, which is the
  release that retires it.
- **The window is one constant in the script, at 7 days.** It bounds the asset set a version has
  to hold, and a page open for longer than it is accepted as lost.
- **Neither read trusts a 200.** A path the version does not hold answers the SPA shell with
  `200 text/html`, so the manifest read parses, and each file read refuses a `text/html` answer.
  Without that, a release would write an HTML page over a chunk name and deploy a file that is
  broken rather than absent. The first release of the file reads exactly that shell, because
  production had no manifest to answer with.
- **It never fails a deploy, and cannot hang one.** An unreachable origin, a missing manifest or
  a file that will not download leaves the build as `pnpm build` wrote it, with a warning naming
  the cause. ⚠ A **stalled** origin is the failure warn-and-ship cannot catch, because nothing is
  thrown, so each read carries a deadline and the whole carry a wall-clock budget — two constants
  beside the window. Shipping a fix for skew matters more than carrying.

**What carrying does not cover.** Five things, and the first two are what a reader of the bullets
above would otherwise assume away:

- **A build reads live production, not the release it replaces.** Two deploys close together, or a
  queued Workers build, can both read the same predecessor's manifest — so the middle release's
  own new chunks are listed by nobody and carried by nobody. It is likeliest on the busiest days,
  which are the days this is for.
- **A build that cannot read the manifest forgets the whole retired set, not just its own carry.**
  The manifest it writes names its own files alone, and the files it did not carry are already
  un-deployed, so one blip costs the chain rather than one release. This repo has measured a fresh
  version answering 500 for files it holds (`docs/testing.md` § "A fresh version can 5xx for its
  own assets"), so it is not hypothetical. Both of these want the carry source to live outside the
  artifact being replaced — an R2 bucket or a CI store, keyed per release.
- **A browser that already failed a chunk request holds the shell under that URL for a year.**
  `/assets/*` is `immutable`, and the fallback is served under the chunk's own URL, so that one
  cached answer cannot be replaced by carrying or by anything else. It costs only the page that
  failed, whose next load asks for the new release's names.
- **The few seconds after a deploy in which edge locations serve two versions, in the other
  direction:** a page loads the new `embed.js` and its chunk request reaches a location still on
  the old version. Cloudflare's version-affinity and gradual-deployment options target that, and
  this repo takes neither (#643 handles the same window in the smoke lane, with a confirming
  second read).
- **The unhashed entry files**, which are mutable and revalidated — `public/_headers` owns that
  half (#148).

**The alternative #651 settled against**, recorded so it is not re-proposed as new: a
`vite:preloadError` listener that reloads the widget once. It covers every case above, at the cost
of an automatic reload losing an in-flight registration draft. The owner chose carrying on
2026-12-08. The two are complements rather than alternatives, so that handler is still the
backstop for this list.

**Where it is checked.** `scripts/carry-release-assets.test.ts` settles which files a release
carries, what its manifest claims, and that `public/_headers` carries a revalidated rule for the
manifest's own path — a pairing nothing else holds, and a rename that moved one and not the other
would leave a release reading a set up to four hours stale (#148).
`tests/smoke/release-assets.smoke.test.ts` reads the manifest off the deploy and HEADs every file
it lists, the carried ones included, which `embed.smoke.test.ts`'s crawl cannot reach — a carried
chunk is one no current entry file names. `tests/smoke/cache-headers.smoke.test.ts` reads the
manifest's headers beside the entry files', since it is the same rule.

## Rolling production back

⚠ **Not rehearsed.** These steps are read off Cloudflare's documentation as of 2026-11-19 and off
wrangler 4.150.0's own `--help`. Nobody has run them against this account. The first person who
does confirms each step and deletes this note.

**How a responder learns production is red.** `production-smoke.yml` reads `sahajatlas.com` after
each production build of `sahajatlas-web`. A red read opens an issue labelled `production-red`, or
comments on the open one (`docs/testing.md` § "A red run files its own ticket"). The lane sees only
what the smoke specs read, so a fault they cannot see arrives another way. The steps are the same.

1. **Read the failing run first.** A rollback restores an earlier build. It does not undo a zone
   setting, or a variable on the Workers Builds trigger that the next build reads again.

2. **Find the last good version**: the one the deployment before the faulty one served. In the
   dashboard, Workers & Pages → `sahajatlas-web` → Deployments. Or, from the repo root, with a
   Cloudflare login, the ten most recent deployments and their version IDs:

   ```bash
   pnpm exec wrangler deployments list --config wrangler.jsonc
   ```

3. **Roll back to it.** In the dashboard, the three-dot menu on that version → Rollback. Or:

   ```bash
   pnpm exec wrangler rollback <version-id> --config wrangler.jsonc --message "<why>"
   ```

   ⚠ **Always pass the version ID.** With none, wrangler takes "the version uploaded before the
   latest version", and every pull-request push uploads a version to this Worker (`ci.yml`), so
   that default can be a pull request's preview build. For the same reason, choose a version that
   was deployed before, never one that was only uploaded: a preview is built with the preview's
   variables.

4. **Open a revert pull request at once.** Workers Builds builds and deploys `main` on every push
   to it, so the next merge ships the fault again over the rollback. Merging the revert deploys a
   fresh build, and that build's check run fires the smoke lane by itself.

5. **Confirm.** A rollback is not a build, so nothing fires the lane. Run it by hand — Actions →
   Production Smoke → Run workflow, or `gh workflow run production-smoke.yml` — and close the
   `production-red` issue once it is green. Nothing else closes it.

**What a rollback covers.** It creates a new deployment that sends all traffic to the chosen
version, on every route and domain of the Worker. A version holds the Worker's configuration and
its static assets, so the earlier build's files come back whole. Cloudflare allows a rollback only
to "the 100 most recently published versions". Its documentation does not say whether a preview
upload counts toward that hundred, and each pull-request push makes one. The limits it lists for
bindings do not apply: this Worker has none.

**`sahajatlas-design` is a separate Worker with its own versions.** Rolling the app back leaves it
alone. It rolls back the same way, with `--config wrangler.design.jsonc`, and no lane reads it
after a deploy.

**How long until a visitor has it.** Cloudflare gives "up to a few seconds" for a deployment
change to reach every location. After that, `public/_headers` decides what a browser still holds:

- The unhashed loader scripts revalidate on every load, so a host page's next load reads the
  restored files.
- `/assets/*` is `immutable`, and safely: every file there is content-hashed, so a cached copy is
  never the wrong content for its URL.
- `/flags/*` is cached long and carries no hash. A faulty flag a browser already holds stays until
  its rule's `max-age` expires, whatever is deployed.
- No rule there sets `Cache-Control` for `index.html` or any other path, so the standalone page
  takes the platform's default. Cloudflare documents that default as
  `public, max-age=0, must-revalidate`. Read it off the live response all the same: #148 was a
  default nobody had read.

A page that was already open keeps running the faulty build until it reloads, and a rollback is
one of the cases the asset carry above does not help with. Carrying runs forward: each release holds
the files of the release before it, so an older page survives a **deploy**. The version a
rollback restores was built before the faulty one existed, so it holds its own files and its
predecessor's — never the faulty build's. A page loaded from the faulty version can therefore
still ask for a chunk nothing serves, and its only cure is a reload.

## Retired: the Accent translation workflows (#99)

This repo once ran two Accent translation workflows
(`.github/workflows/{push,sync}-accent.yml`, `accent.json`). #99 deleted them: every run
had failed since 2026-06-22 on EOL Node 16, so the sync was already dead, and reviving it
would have re-armed a push-to-`main` job with repo write access running an unpinned
global install alongside `ACCENT_API_KEY`. Locale JSON under `public/locales/` is gone
altogether since #198 — SahajCloud owns the copy, and its own translator tooling owns the
workflow those two workflows were for.
