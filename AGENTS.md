# Sahaj Atlas — Developer Guide

Sahaj Atlas is a map-based atlas of Sahaja Yoga events and venues. Host sites embed it
as the `<sahaj-atlas>` web component with an API key. It renders a full Mapbox
experience, with a country → region → area → venue → event hierarchy.

> **Supported agents**: Claude Code, OpenAI Codex, Cursor, and other AGENTS.md-compatible
> tools. `CLAUDE.md` is a symlink to this file, so every nested guide pairs the same way
> and both ecosystems read identical rules. Claude-specific machinery (hooks, skills,
> commands) stays in `.claude/`.

## Overall instructions

- **Package manager**: `pnpm` (`pnpm@9.15.0`). Do not use `npm` or `yarn` to install, run,
  or execute packages — a hook blocks them. `npm view` and `npm why` are fine. They only
  read the registry. `.npmrc` sets `engine-strict=true`, so an install on a Node release that
  any `engines.node` in the tree refuses fails, naming the package, instead of warning (#598).
  The install is that gate, so no spec duplicates it. ⚠ `pnpm install --force` skips the check.
- **Run `git` from the project root.** Do not chain `cd <project> && git …` or use
  `git -C <path> …`. A hook blocks both forms.
- **Prefer an MCP tool over `WebFetch`** when an MCP server covers the source. Use the
  **github** MCP for issues, PRs, and code search. Use the **Playwright** MCP to drive the
  running widget in a browser — screenshots, clicks, map interaction. See
  `docs/mcp-setup.md`.
- **Modular rules and docs: two loaders**, split by scope, not by subject.

  - **Nested `AGENTS.md` files** cover a directory's own scope, and each loads when an agent
    reads a file in that directory. Find them all:
    `find . -name AGENTS.md -not -path './node_modules/*'`.
  - **`docs/rules/*.md`**, symlinked into `.claude/rules/`, cover a set of files no single
    directory names. `docs/testing.md` is one too (`.claude/rules/testing.md`), kept at its
    own path because the specs cite it there; § Testing below is its always-loaded summary.
    Each declares a `paths:` front-matter list and loads on a glob match.
    ⚠ The key is `paths:`, not Cursor's `globs:`/`alwaysApply:` — Claude Code ignores
    those. A rule with no valid `paths:` loads unconditionally — several here once did,
    silently. List them: `ls -l .claude/rules`.

  **The rule bodies live in `docs/` (`docs/rules/`, plus `docs/testing.md`), symlinked into
  `.claude/rules/` on purpose:** a
  direct write under `.claude/` triggers Claude Code's Protected Paths guard, which can
  stall an unattended run for good (it once cost ~75 minutes). A symlink editable outside
  `.claude/` still loads under its `docs/rules/…` name. Do not move content back into
  `.claude/`. Full guard rationale: `claude-workflow/CLAUDE.md`.

  Other reference docs live in `docs/*.md`. Read the guide for a subsystem before you
  edit it.

- **Commit messages** end with two attribution trailers: `Co-Authored-By:` naming the model that
  wrote the commit, then `Claude-Session:` linking the session. This file deliberately pins
  neither — the model name is whichever one ran, so a fixed one here goes stale at the next
  release, and did. Take both lines from the session's own attribution, or read them off
  `git log` when unsure.

## Project overview

| Concern  | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routing  | `react-router` v8 over a hand-written history (`src/router.tsx`, `src/lib/shape/routing.ts`). The route is the `?atlas=` query parameter on the host's page URL — indexable, shareable, and it never touches `#anchor`. `routing=path` puts it in the pathname instead, under a prefix from the client record's `canonical.embed`, so path mode waits for that record before it routes. It uses in-memory routing only where the document refuses `replaceState` (#154).                                                                                                                                                                                                                      |
| i18n     | `i18next` plus `react-i18next`. One namespace, served per locale by SahajCloud's `sy-atlas-translations` global (#198); the keys themselves are declared here, in `src/config/translations/schema.json`, and i18next boots from the English those declarations carry (#559).                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Calendar | **Our own React views**, no third-party grid: CalendarView's Month (a table of day boxes on a computer, a dot grid and the chosen day's list on a phone) and its Week list; Back, and inline the toolbar's List, lead back to the list it was opened from. The view is its own route — `/calendar` and `/calendar/week` — so `resolveStack` reads it and every reader of the stack already holds it; `canonicalCalendarRoute` redirects the older `?view=week` (#576). The Week's first day stays the `week` parameter when it is not today (`calendarWindow`, `lib/shape/calendar.ts`). `dates` stays an ordinary filter in both views, so the arrows never touch a range the visitor chose. |
| Deploy   | **Cloudflare Workers** static assets — see `docs/rules/deployment.md` (#266, #279, #280, #283). Deep-link fallback via `assets.not_found_handling`, headers via `public/_headers`, indexing policy in `public/robots.txt`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**The host-facing contract lives in `docs/embedding.md`** (the integrator guide) and
`CHANGELOG.md` — attributes, the CSP a host must send, sizing, the URL shape, privacy.
Update both in the same PR whenever a host can observe the change. They are the only
documentation an embedding site ever reads: the README's own snippet once told hosts to
load a filename the build had never emitted, for months (#93). An origin added to a
fetch, an attribute added to `Widget.tsx`, a new `<style>` injection, or a change to what
the map requests — each one lands in that guide's CSP table.

**A browser capability is part of that contract too, and our own source does not
enumerate them.** Permissions Policy can silently deny a capability like `geolocation`
to a cross-origin frame, and a host can deny it to a script embed with a header.
Grepping `src/` for `navigator.geolocation` finds only the locator's map-less fallback
(`use-locator.tsx`): the map's "find my location" makes the same call inside mapbox-gl, where
only `<GeolocateControl />` is ours. Enumerate capabilities from the rendered control
list and the libraries behind it, never from a grep. `docs/embedding.md`'s
Permissions Policy table holds the specifics.

## Essential commands

```bash
pnpm build:worker # the app Worker's Builds command (#280) — pnpm build, plus a dormant rm -f
pnpm test:smoke   # smoke specs vs a deployed preview (needs PREVIEW_URL)
pnpm test:browser # build for the browser lane, then Playwright against fixtures (CI gate)
pnpm test:coverage # the unit lane with coverage, failing under its floor (CI's gate job runs this one)
pnpm size         # eager-payload budget (CI gate — run after pnpm build)
pnpm review:embed # serve dist/ as REAL host-page embeds for browser review (after pnpm build)
pnpm check:wrangler # both Worker configs, dry run (CI gate — after pnpm build + ladle:build)
pnpm test:a11y    # the accessibility gate, in a browser (CI gate — after pnpm ladle:build)
pnpm format:check # prettier over every file it formats, docs included (CI gate); pnpm format fixes
```

These CI gates exist because each one once missed something, unnoticed (#99): `pnpm size`
and `pnpm test:a11y` (`scripts/AGENTS.md`, #432), Dependency Review and `pnpm check:wrangler`
(`docs/rules/deployment.md`), and Smoke (`docs/testing.md`). **`pnpm lint` checks no formatting at
all** — `eslint.config.js` carries no `prettier/prettier` rule, so `pnpm format:check` is the only
gate over formatting, for every file prettier parses (#468). It is the one CI step a docs-only
change still runs, because a doc is what it exists to check, and the one the per-edit hook cannot
pre-fix for Markdown (`src/AGENTS.md`). Never import a value across the
`src/loader/` seam — duplicate it into `literals.ts` and pin both copies in
`literals.test.ts` (#153).

## Conventions (see the nested `AGENTS.md` files and `docs/rules/` for detail)

- **`src/lib/`** is pure domain helpers — no React, no i18n. Static country-keyed tables live
  there (`share/platforms.ts`, `country-sites.ts`), not in a `src/data/`. Failure KIND is domain
  (`lib/report.ts`); its copy and buttons are UI, so `ERROR_POLICY` lives with the fallbacks.
  ⚠ **`lib/overlay.ts` is the one presentation module here**, and always was: it reads the theme
  root and holds the frame every fixed descendant resolves against. `DESIGN_SYSTEM.md` § Styling
  says where a shared skin belongs.
- **API layer**: every fetcher in `src/config/api/fetch.ts` parses the response through a
  zod schema from `src/types/`. Keep that contract. See `docs/rules/data-layer.md`.
- **State**: zustand stores (`src/config/store.ts`) are the single source of truth for the
  map view and the registration draft. Search filters live in the
  URL query instead (`use-filters.ts`). Read stores with `useShallow`
  selectors in hot paths, such as the map. See `docs/rules/i18n-and-state.md`.
- **i18n**: **the keys are ours; the live wording is the CMS's.** Every key the widget reads is
  declared in `src/config/translations/schema.json` (#559), with its English and its translator
  note — added, renamed or removed in the same PR as the `t()` that reads it, and copied to
  SahajCloud on merge by sydevs/claude-workflow#335. A rename that keeps its translations carries
  `renamedFrom`. The boot English is built from those `default`s, which also type every `t()`
  key; there is no committed snapshot and no `pnpm sync:translations` any more. **Do not hand-edit
  copy for a live widget here** — wording in every language, English included, is edited in
  SahajCloud's admin, and a `default` is only where a key starts. **This file declares the keys
  SahajCloud's own server reads too** — `emails`, `seo`, `event.auto_title` and
  `common.chrome.widget_label` — each marked `reader`, which keeps it out of the boot
  English, the `t()` key type and the bundle, and a marked TAB out of the widget's `select`
  (sydevs/SahajCloud#1324).
  SahajCloud declares no atlas key of its own and composes nothing: the synced copy of this file
  is the whole declaration there, and a contract check in its CI refuses a hand edit to it. So a
  key only that server reads is added HERE, marked, and arrives on this repo's next merge.
  A string only a screen
  reader speaks — an `aria-label`, an `sr-only` span, a live-region announcement — lives in
  `src/config/a11y/` instead and is read as `t('<group>.a11y.<key>')`: add it to `en.json`, describe
  it in `context.json`, and machine-translate it into every other locale's file in the same PR
  (`a11y.test.ts` refuses a gap). SahajCloud declares no `a11y` key. The offered languages come
  from `sy-atlas-config.availableLocales` at runtime (`src/hooks/use-available-locales.ts`), not from a
  list in this repo. `src/config/translations.test.ts` pins the declaration against every call
  site, in both directions and with no exemption list. Key shape and the single-writer rule live
  in `docs/rules/i18n-and-state.md`.
- **Navigation**: the UI is a URL-driven drawer stack (`src/views/`) — the pathname decides
  which drawers are open, and there is no drawer-stack store. Dismissal is history-aware: it
  goes chronologically back when in-widget history exists, and climbs only for a fresh deep
  link — never popping the host page's history. Every page below the root says "Back to …"
  where it lands, and the view the host opened the widget on (`useLandingView`) is a root too,
  which Back never climbs out of. An X is left to a panel covering a view that stays live behind
  it — the filters, and the add-a-class step panel. The mechanism is in
  `docs/rules/i18n-and-state.md`.
- **Inline embed, layout, responsive**: every embed opens inline in the host's page, the map
  opens over it on request, and the widget adapts to its own box, not the window. Detail and
  reasoning: `src/components/AGENTS.md` (#107, #161, #169). Never put `contain: layout` on the widget's
  scope root.
- **Map**: layer definitions live in `src/components/organisms/Mapbox/layers.ts`. Never
  inline layer paint or layout in JSX. Camera control goes through the `MapController`
  seam (`src/hooks/use-map-controller.tsx`), a no-op when `map=false`, so no view needs to
  branch on whether a map exists. See `docs/rules/mapbox.md`.

## Environment

See `docs/environment.md` for the full variable reference and the client-exposure rule.

Never commit a real secret. `MAPBOX_SECRET_ACCESSTOKEN` (`sk.…`) and other non-`VITE_`
secrets must never reach client code — the bundle is public.

## Deployment

Two Cloudflare sites deploy from this repo, both on Workers static assets: the app,
`sahajatlas-web`, serving `sahajatlas.com`, and the Ladle playground, `sahajatlas-design`
(#266, #279, #280, #283). ⚠ `sahajatlas.pages.dev` is withdrawn rather than redirected, and
claimable by anyone since #283 deleted the project behind it. Source maps are
uploaded, then deleted — never deployed (#130). Topology, the `public/` deploy files, the
source-map policy, the deploy-side CI gates and the rollback runbook: `docs/rules/deployment.md`.

Use the **cloudflare-docs** MCP for Cloudflare Workers questions. ⚠ Its published
docs do not cover every wrangler config key — see `docs/mcp-setup.md` for what settles one
when they are silent (#279).

## Git / PR workflow

- Branch from `main`: `<type>/<short-slug>` (e.g. `feat/venue-clustering`).
- Use conventional commits: `<type>(<scope>): <subject>`. Find the scopes in use with
  `git log --oneline -50`.
- Use the `workflow` plugin's skills: `/workflow:file-ticket`,
  `/workflow:implement-ticket`, `/workflow:finalize-pr`, `/workflow:implement-roadmap`,
  `/workflow:dev-server`.
- Never force-push `main`. Never skip hooks (`--no-verify`). Never commit `.env.local` or
  any `sk.`/API secret.

### Stacked PRs — and what to do when the base lands

A PR can be based on another feature branch instead of `main` (#81 and #83 were both
stacked on `feat/calendar-view`). Two consequences:

- **The PR diff includes the base's un-pushed commits** until the base is pushed. A
  stacked PR can look noisier than it really is.
- **This repo squash-merges.** When the base lands, `main` gains ONE commit matching the
  base's content but sharing no ancestry with it. Rebase a stacked branch. Never merge it
  — `git merge origin/main` replays your pre-squash history against the squash and
  conflicts for no real reason. It once produced over 20 conflicts, including
  `pnpm-lock.yaml` and add/add conflicts on files neither side had meaningfully touched.

**To rebase one** — the overlap check, the `--onto` rebase, and the cherry-pick fallback
when the rebase needs approval you don't have yet — follow `docs/stacked-prs.md`.

### PR workflow (3 phases)

PRs move through Implement → Adjust → Finalize. The `workflow` plugin's
`implement-ticket` and `finalize-pr` skills (`sydevs/claude-workflow`) define these
phases in full, including why they batch CI runs instead of pushing on every change.
Both are enabled in `.claude/settings.json`.

This repo's own variation lives in `.claude/workflow.json`: the lean gate, the contract
step, the security-review trigger paths, and the autonomy allowlist.

## Testing

Three lanes: the node-only **unit** lane (`pnpm test:run`), the fetch-only **smoke** lane
(`pnpm test:smoke`, against a deployed preview), and the **browser** lane (`pnpm test:browser`:
this commit's build on real host pages in Chromium, every request answered from fixtures).
Validate only what your change can break:

- **Per edit**, the PostToolUse hook runs the specs that edit selects, inside a time budget
  (`docs/testing.md`). To run more, name them: `pnpm test:run <spec>…`.
- **Before a PR**, run the lean gate, `.claude/skills/pr-prep/check.sh` (lint, typecheck,
  `test:run`); `--full` adds the build and `pnpm size`. ⚠ **Run `pnpm format:check` beside it** —
  the lean gate does not, and it is a Protected Path no unattended run can extend, so a doc edit
  otherwise passes locally and reds the required check (#468). Run `pnpm test:browser` when the
  change reaches what a host page renders or requests. Leave `ladle:build`, `check:wrangler` and
  smoke to CI unless you are debugging one.

Never add `@testing-library/react` or make jsdom the default — a spec opts in per file with
`// @vitest-environment jsdom`. Never count a new assertion as coverage until you have watched
it fail against the defect. Never assert a bare 200 in a smoke spec: the SPA fallback answers
200 for any path. Never publish the smoke preview with `wrangler preview`. Never let a
browser-lane test retry or reach a real host: fix the flake, and answer a new request from a
fixture (`src/mocks/sahajcloud.ts` for SahajCloud).

`docs/testing.md` holds the reasons, the measurements and the rest of the conventions. It
loads by itself when you read a spec, a vitest config or the test tooling.
