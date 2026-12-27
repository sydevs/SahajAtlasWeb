# MCP setup

MCP servers are declared in `.mcp.json` (project root). Each user enables
servers per-user in `.claude/settings.local.json`
(`enabledMcpjsonServers`).

## Configured servers

### playwright (`mcp__playwright__*`)

- Transport: stdio (`npx -y @playwright/mcp@latest`).
- SahajCloud and WeMeditateWeb run the same server, so Claude drives a browser
  the same way in all three repos.
- A real browser for driving the running widget: navigate, click the map,
  fill the registration form, take screenshots. This is the **visual
  verification** path for a map-heavy UI with no automated test suite.
- Typical loop: run `pnpm dev` (Vite on :5174), point the Playwright MCP at
  `http://localhost:5174`, then interact and screenshot.

### cloudflare-docs (`mcp__cloudflare-docs__*`)

- Transport: HTTP (`https://docs.mcp.cloudflare.com/mcp`).
- Search Cloudflare docs (Workers, static assets, redirects, build settings).
  This repo deploys to Workers static assets (`docs/rules/deployment.md`).
  Reach for this instead of `WebFetch` for Cloudflare deployment,
  static-asset, or build-config questions.
- ⚠ It searches the published docs, which do not cover every wrangler config
  key — `previews` is one they omit. When the docs are silent, read
  `node_modules/wrangler/config-schema.json` and confirm with
  `npx wrangler deploy --dry-run --config <file>`: wrangler warns on an
  unexpected top-level field, so silence there is a positive result.

### payloadcms-docs (`mcp__payloadcms-docs__*`)

- Transport: stdio (`mcpdoc`, via `uvx`), reading
  `https://payloadcms.com/llms.txt` as its docs source.
- Search PayloadCMS docs — collections, fields, hooks, access control, the
  REST and SDK client shapes SahajAtlasWeb consumes from SahajCloud. Reach
  for this instead of `WebFetch` for PayloadCMS API or config questions.

## Enabling

`.claude/settings.local.json` lists the enabled servers under
`enabledMcpjsonServers`. If a server does not show up, check that it is listed
there and that `.mcp.json` is valid JSON.

## Preferences

- Prefer `gh api` over `WebFetch` for github.com content. There is no GitHub
  server (why: sydevs/claude-workflow docs/why.md#github-is-gh-api-rest).
- Prefer the **Playwright MCP** over guessing whether a UI or map change
  works — drive the real widget and look.
- Prefer the **payloadcms-docs MCP** over `WebFetch` for PayloadCMS
  documentation.
- `.claude/settings.json` pre-allows `mcp__playwright__*` and `Bash(gh api:*)`.
  Four `gh api` paths ask first — PR merges, rulesets, branch protection and
  git refs — so each belongs to an attended session. A prompt does not fail an
  unattended run: it waits out its lease having written nothing.
