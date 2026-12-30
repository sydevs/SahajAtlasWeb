# Environment

Vite exposes only **`VITE_`-prefixed** environment variables to client code, through
`import.meta.env.VITE_*`. Every `VITE_` variable ships inside the public bundle — anyone can
read it in the browser. A variable without that prefix stays build-time only: Vite never inlines
it into client code. So a secret must never carry the `VITE_` prefix, and a `VITE_` variable must
never hold a secret. This is the rule that decides where a new variable belongs, and the only
place it is stated — everywhere else in this repo just points here.

## Files

- **`.env`** — committed, non-secret defaults (API endpoint, host).
- **`.env.local`** — gitignored (matched by `*.local` in `.gitignore`). Put secrets and
  machine-specific overrides here. **Never commit it.**

## Variables

| Variable                   | Where                                 | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SAHAJCLOUD_URL`      | `.env`                                | SahajCloud origin. The client appends `/api`. Default `https://cloud.sydevelopers.com`. Local backend: `http://localhost:3000`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `VITE_SENTRY_DSN`          | Cloudflare — **Production + Preview** | Sentry ingest DSN for automatic error reporting (issue #108). Use the **modern public-key form** `https://<key>@<host>/<project>`. The legacy `https://<key>:<secret>@…` form puts a real secret in the public bundle. A DSN is write-only, so it is public by design. This repo still does **not** commit it to `.env`: a committed DSN would send every fork, preview, and `pnpm dev` into the production project. Set it per Workers Builds trigger in the Cloudflare dashboard. This org is in Sentry's **DE region**, so the ingest host is `o…​.ingest.de.sentry.io` — not `…us…`, which is what the DSN's own text will tell you. **The integrator CSP needs no edit for it**: `docs/embedding.md`'s `connect-src` row already carries `*.sentry.io`, wide on purpose so a regional host matches (#123). **Unset, `reportInternalError` only logs to the console** — the SDK chunk is never fetched, and that is the only gate there is: the `error-reporting` embed attribute was removed in #149. **Preview carries one too, and that is load-bearing, not a convenience** (#232): `boot-origins.smoke.test.ts` reads the ingest host back off the deploy, and `assert-preview-host.mjs` refuses the Worker's own production host, so a preview is the only deploy the PR gate can observe. ⚠ Since #282 the preview's copy is an **Actions secret in this repo**, read by `ci.yml`'s publish build — not a Cloudflare Preview-environment variable. The production deploy's stays in the dashboard. |
| `VITE_SENTRY_ENVIRONMENT`  | Cloudflare — **Preview**              | The `environment` tag on every reported event (#232). It replaced `import.meta.env.MODE`, which reads `production` for **every** `vite build`, preview included — so with a DSN on Preview, preview noise would be indistinguishable from the events that matter. Set it to `preview` there and leave Production alone: unset, a build defaults to `production` and `pnpm dev` to `development`, so nothing gets mislabelled. Not a secret, and not in `.env`, where it would be inert anyway — nothing reports without a DSN.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `SENTRY_AUTH_TOKEN`        | Cloudflare                            | **Build-time only, and a real secret** (issue #130). It carries no `VITE_` prefix, so Vite cannot inline it. **`pnpm assert:maps` also greps every emitted file for its value** and fails the build if it appears — a gate, not a habit. Its presence switches source-map upload on. Set: `build.sourcemap: 'hidden'`, and `@sentry/vite-plugin` uploads the maps, then deletes them. Unset: **no maps are emitted at all**, and the build matches one from before #130 byte-for-byte. See runbook step 2 for the token scopes it needs. The plugin never creates, finalizes, or sets commits on a release. Still, the upload call stays release-scoped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `SENTRY_ORG`               | Cloudflare                            | Sentry organisation slug. Build-time only. Required **whenever `SENTRY_AUTH_TOKEN` is set** — a half-configured build fails loudly instead of shipping green with every frame still minified.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `SENTRY_PROJECT`           | Cloudflare                            | Sentry project slug. Build-time only, with the same requirement as `SENTRY_ORG`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `VITE_MAPBOX_ACCESSTOKEN`  | `.env.local` **+ Cloudflare**         | Mapbox GL **public** token (`pk.…`) — safe to ship in the bundle. **Not dev-only**: it is absent from the committed `.env` and inlined at build time, so a deploy without it draws an empty canvas rather than tiles — which is how you know the app's production trigger already holds it (#280, #283). Every target that builds the app needs it, Preview included, or a reviewer reads a map-less widget. **The playground, `sahajatlas-design`, needs it on both its triggers too**: its map stories and its whole-widget story draw the map with it, and without it render map-less.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `VITE_SAHAJCLOUD_API_KEY`  | `.env.local` **+ Cloudflare**         | Published `sahaj-atlas-client` API key, sent as `Authorization: clients API-Key …`. **Not dev-only.** The standalone build defaults to it when the URL carries no `?key=` (`main.tsx`: `searchParams.get('key') \|\| import.meta.env.VITE_SAHAJCLOUD_API_KEY`). This is why `sahajatlas.com` renders keyless — the app Worker's production trigger sets it. ⚠ **Set it on every one of the app Worker's Builds triggers, preview included.** Without it, every preview deploy answers `Missing api key` and shows the configuration-error screen. A reviewer must then append `?key=…` by hand. This cannot default in `vite.config.ts` — there is no Cloudflare-provided fallback. It must also stay out of the committed `.env`, or every fork and every `pnpm dev` would carry it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `VITE_WEMEDITATE_MAP_URL`  | `.env`                                | Where a **framed** embed's "Expand map" sends a visitor (#161). A frame cannot expand — `position: fixed` resolves against the frame — so the button opens this URL in a new tab. Public by design. It is a **default, not a final answer**: per-region canonical ownership (SahajCloud #634) will eventually replace it with the region owner's own site. An invalid or non-`https:` value defaults to the literal default instead of reaching the anchor. The `Button` atom refuses an unsafe href by rendering an unlabelled `<span>`. Otherwise, a typo would ship an embed with no way out. ⚠ **The link carries no route today**: `wemeditate.com/map` runs the new widget with `routing=path` (#252), so its route is the pathname and `?atlas=` carries only the route's query — an appended route is still dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `VITE_FATHOM_ID`           | Cloudflare — **Production only**      | Fathom analytics site id, `qqwctiuv` (the Sahaj Atlas site SahajCloud's Analytics dashboard shows). Inlined at build time: unset, the build strips the tracker entirely, and the dashboard reads zero with nothing to say why. That happened from the move to Workers Builds until 2026-12-04, because this row listed `.env.local` alone and the production trigger never got a copy. **Leave it off Preview and out of `.env.local`**: pageviews are recorded under the client record's primary domain, not the deploy's own host, so a preview or `pnpm dev` run against a real client key would count as that client's real traffic. Analytics is also off when the primary domain contains `localhost`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `SAHAJCLOUD_DOCS_PASSWORD` | `.env.local`                          | HTTP basic-auth password for the SahajCloud OpenAPI docs. Used **only** by the `pnpm types:openapi` script. Never `VITE_`-prefixed — tooling-only, never in the bundle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**The widget carries no Turnstile configuration.** Its captcha renders in a page SahajCloud serves
(`GET /api/atlas/challenge`, sydevs/SahajCloud#1072), which holds both halves of the key.

## GitHub Actions secrets — the smoke lane's preview (#282)

The `Smoke` job builds the app and publishes its own Workers preview, so five values live in
**GitHub Actions secrets** rather than in Cloudflare. The three `VITE_*` values are this
repository's own. The Cloudflare pair are **`sydevs` organization secrets**, granted to selected
repositories (this one and WeMeditateWeb), so add a repository there rather than here. They are
read only by `.github/workflows/ci.yml`'s smoke job. Nothing else in the repo reads them, and a
fork cannot: `pull_request` gives a forked run no secrets at all, which is exactly why a fork's
smoke run is an annotated skip rather than a red check.

| Secret                    | Purpose                                                                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CLOUDFLARE_API_TOKEN`    | The preview upload. ⚠ Scope it to **Workers only** — nothing here touches Pages, a zone, or an account setting. SahajCloud's `CLOUDFLARE_API_KEY` is a different token, scoped to Images, Stream and R2, and cannot upload a Worker. |
| `CLOUDFLARE_ACCOUNT_ID`   | The account the preview publishes into.                                                                                                                                                                                              |
| `VITE_SENTRY_DSN`         | Not optional for a preview: `tests/smoke/boot-origins.smoke.test.ts` **fails** when an origin pattern finds nothing, and the ingest host is one of its two (#232).                                                                   |
| `VITE_SAHAJCLOUD_API_KEY` | Without it the preview serves the configuration-error screen instead of the keyless world list, and a reviewer reads nothing off it.                                                                                                 |
| `VITE_MAPBOX_ACCESSTOKEN` | Without it the preview draws an empty canvas instead of tiles.                                                                                                                                                                       |

⚠ **Until all five exist, every same-repo pull request but a Dependabot-triggered one fails its
`Smoke` check**, with a message naming all five. The plan step gates on each one, so a
half-entered set cannot publish a preview whose build silently lacks a `VITE_*` value — that would
arrive as a spec failure blaming the deploy. That is deliberate: the alternative is a green check
that read nothing, which is the hole #99 closed. A run Dependabot triggered is given the
Dependabot set and never reads these, so entering them changes nothing for it and it skips
quietly instead (`docs/testing.md` § "The smoke lane's three invariants").

`VITE_SENTRY_ENVIRONMENT: preview` is a plain workflow value in `ci.yml`, not a secret — unset, a
build tags itself `production`. `VITE_SAHAJCLOUD_URL` keeps `.env`'s committed default.
`SENTRY_AUTH_TOKEN` is
deliberately **not** set for a preview: no maps are emitted at all and `pnpm assert:maps` passes,
which is the simplest correct state.

## Secrets that must NOT reach the client

- `MAPBOX_SECRET_ACCESSTOKEN` (`sk.…`) — a Mapbox **secret** token, for its token-management
  API. It carries no `VITE_` prefix and must never appear in client code or in a commit. The
  `security-scan` hook blocks staged files containing `sk.`/secret patterns.

- `SENTRY_AUTH_TOKEN` — see the table above. Build-time only, never `VITE_`-prefixed. ⚠ It was
  the only secret in this repo read by a build rather than run by hand until #282 added the
  Actions secrets above, and it is still the only one a **deploy** build reads.

(`ACCENT_API_KEY` used to live here, for the Accent translation-sync workflows. Those were
deleted in #99 — see `docs/rules/deployment.md` → "Retired: the Accent translation workflows" —
so nothing in this repo reads that secret now, and it can be revoked.)

## Runbook — provisioning Sentry source-map upload (issue #130)

**Merging the code does not turn this on.** This repo's half emits, uploads, and deletes the
maps. Everything below is a Sentry or Cloudflare dashboard action. Until you do it, the build
behaves exactly as it did before #130: no maps, no upload, minified frames. Nothing here happens
from this repository — build configuration and environment variables live in the Cloudflare
dashboard, per Workers Builds trigger (`docs/rules/deployment.md`).

1. **Provision the Sentry project, and check `VITE_SENTRY_DSN` is set on both the Production
   and the Preview environment** — it is the precondition for the whole loop, since maps with no
   events to symbolicate are inert. This step read "skip if already set" for seven weeks while it
   was set on neither, and the project took zero events in all that time (#232). Read it back
   instead of assuming: fetch `/` from the deploy and grep the `/assets/*.js` it names for
   `ingest`. While in Sentry, apply the two settings #108 flagged, which #130 does not change:
   enable **"Prevent Storing of IP Addresses"** and set a short retention.
2. **Create an auth token for source-map upload.** An organisation token (`sntrys_…`) is the
   modern form. Grant the scopes Sentry currently documents for source-map upload —
   **`project:releases` and `org:read`** — and check them against Sentry's docs when you
   provision.
   **The plugin's `create`/`finalize`/`setCommits: false` settings do not mean the token needs
   no release scope.** Those settings only switch off the extra release create, finalize, and
   set-commits calls. The upload itself stays release-scoped: the plugin runs the `sentry` CLI's
   `sourcemap upload` in-process with `release: <sha>`, because it infers a release name from
   git even with all four release actions off. An under-scoped token receives a 403.
   `errorHandler` logs it, the deploy goes green, and production ships minified forever — the
   exact state #130 exists to end, reached through its own runbook. So **check the build log
   after the first credentialed deploy.** Do not assume it worked.
3. **Add all three variables to every target that builds the app** — `SENTRY_AUTH_TOKEN`,
   `SENTRY_ORG`, `SENTRY_PROJECT`. Set all three, or none: a build with the token but not the
   other two **fails on purpose**, instead of deploying green with nothing uploaded.
   - **Production: yes.** These are the frames anyone will ever read.
   - **Preview: recommended, not required.** The smoke lane exercises preview deploys, so this
     is where to check symbolication end-to-end before trusting it in production. The cost is
     one artifact bundle per preview build.
   - ⚠ **Workers Builds keys them per trigger** (#280), and a preview trigger inherits nothing
     from a production one. The `sahajatlas` Pages project held its own copies per environment
     until #283 moved the domain off it.
4. **`sahajatlas-design` (the Storybook component library, #279): do NOT add them.** It builds through
   `.storybook/vite.config.ts`, which never loads the root config, so the plugin cannot run there.
   Verified: with all three variables set, `pnpm storybook:build` still emits no maps, uploads
   nothing, and its output carries no token. The Vite config is the reason, not the platform.
   `wrangler.design.jsonc` declares no `vars`: they are runtime-only, and this target runs no
   Worker code.

**Checking it once the variables are set.** The repo cannot check this itself — it needs a real
DSN and a real token:

- Check that the build log shows the upload step, with no `✗ sentry:` line — on each target you
  set the variables on, since each builds on its own.
- Check that the deployed output still carries no maps. The build fails on its own
  (`pnpm assert:maps`) if any survive, so a successful deploy is already that proof.
- Force a real error on the deployed preview. Check that the Sentry issue resolves to an
  original file and line, not a hashed chunk. An upload failure is deliberately **non-fatal** —
  the deploy proceeds without maps — so a green deploy alone does not prove symbolication. Only
  the build log or the issue itself proves it.

## In the embedded widget

When embedded, the host page supplies the API key (and optional locale) on the loader script's
own URL. The element takes no attributes at all (#149) — `docs/embedding.md` is the contract:

```html
<script type="module" src="https://sahajatlas.com/auto.js?key=…&locale=en"></script>
```

Add `&map=false` to render content only — no map canvas, no Mapbox token needed.

In the standalone build, the key comes from `?key=` on the URL, falling back to the build-time
`VITE_SAHAJCLOUD_API_KEY` — in dev **and in every deploy**. This is why `sahajatlas.com` needs no
`?key=`, and why a preview without that variable set does. See `src/main.tsx`, `src/Widget.tsx`,
and `src/config/api/auth.ts`.

## Third-party services (no key)

- **No IP-geolocation service.** The visitor's approximate location is `/geo.js`, a module the
  app Worker builds per visitor from Cloudflare's own `request.cf` (`worker/index.ts`,
  `worker/geo.mjs`); nothing to configure. `pnpm dev` and `vite preview` answer it with Prague
  instead (`devApproxLocation` in `vite.config.ts`), and `ATLAS_DEV_GEO=off` answers no location.
  The `ipwho.is` lookup this replaced is gone.
