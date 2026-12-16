import { describe, expect, test } from 'vitest'

import { fetchPreviewSettled, PREVIEW_URL, skipWithoutPreview } from './_helpers/preview'

// Does the deploy fetch from itself, or from a developer machine? Every other spec in this lane
// asks only whether a file was deployed — `robots.txt`, `auto.js`, `index.html`, `_redirects`
// until #283 — and all stayed green while the widget rendered nothing (`docs/testing.md`).
// This one asks whether the files point anywhere real: since #198 one door carries the copy too.

/** The `assets/*.js` files the standalone entry loads immediately: its `<script>` tag and its modulepreloads. */
const ASSET_REF = /(?:src|href)="(\/assets\/[^"]+\.js)"/g

/**
 * A host pattern that flags a build configured for a developer's machine. It matches
 * loopback addresses and the RFC1918 private ranges. A visitor's browser cannot reach
 * any of them. A build that names one kept a `.env` default it should have overridden.
 */
const PRIVATE_HOST =
  /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?/

/**
 * Each origin this build actually requests from, found by the path it composes —
 * `${VITE_SAHAJCLOUD_URL}/api` for the data and the copy, and the `VITE_SENTRY_DSN` ingest host.
 * ⚠ **This was two origins until #198**, the other `${VITE_HOST}/locales/…`, the one the original
 * defect was about. Targeted, not a sweep: a blanket scan flags a healthy deploy too.
 */
const REQUEST_ORIGINS = [
  {
    label: 'SahajCloud API (VITE_SAHAJCLOUD_URL)',
    pattern: /(https?:\/\/[^"'`\s\\)]+?)\/api["'`]/,
  },
  // Crash reporting, from `VITE_SENTRY_DSN` (#232) — presence, not reachability. Two caveats:
  // ⚠ it can only ever see a preview, since `scripts/assert-preview-host.mjs` refuses the Worker's
  // own production host, so a green run says nothing about production. ⚠ the `sentry.io` anchor
  // stops a lookalike `<key>@<host>/<digits>` literal standing in for the DSN and going green.
  {
    label: 'Sentry ingest (VITE_SENTRY_DSN)',
    pattern:
      /(https?:\/\/)[^"'`\s\\/@]+@([^"'`\s\\/@]*\bingest\.[^"'`\s\\/@]*sentry\.io)\/\d+["'`]/,
  },
] as const

/**
 * The eager graph, fetched once. `retry: 2` in the smoke config would otherwise triple fourteen
 * round trips. Lazy, so a run with no preview URL never touches the network; a failure is not
 * cached, because the preview was published seconds earlier and caching a rejected promise would
 * make all three retries identical and instant instead of independent.
 */
let graph: Promise<{ path: string; body: string }[]> | undefined

function fetchGraph() {
  graph ??= (async () => {
    const index = await fetchPreviewSettled('/')

    expect(index.status).toBe(200)

    const html = await index.text()
    const paths = [...new Set([...html.matchAll(ASSET_REF)].map((m) => m[1]))]

    // The entry script plus its modulepreloads. An empty list would make every
    // assertion below pass vacuously, so this check catches that failure on its own.
    expect(paths.length).toBeGreaterThan(0)

    return Promise.all(
      paths.map(async (path) => {
        const res = await fetchPreviewSettled(path)

        expect(res.status, `${path} did not serve`).toBe(200)

        return { path, body: await res.text() }
      }),
    )
  })().catch((err) => {
    graph = undefined
    throw err
  })

  return graph
}

/**
 * Reads each request origin from the shipped bundle. This FAILS when it cannot find one rather
 * than returning an empty result: a minifier change, or a refactor that composes the URL
 * differently, would otherwise make every assertion below pass vacuously — which
 * `docs/testing.md` names the hardest failure mode to notice.
 */
async function requestOrigins() {
  const graph = await fetchGraph()

  return REQUEST_ORIGINS.map(({ label, pattern }) => {
    const hits = [
      ...new Set(
        graph.flatMap(({ path, body }) => {
          const found = body.match(new RegExp(pattern, 'g')) ?? []

          // A DSN puts its public key between the scheme and the host, so that origin
          // arrives in two capture groups rather than one.
          return found.map((hit) => ({ path, origin: hit.match(pattern)!.slice(1).join('') }))
        }),
      ),
    ]

    expect(
      hits.length,
      `no ${label} origin in the eager graph — unset on this environment, or moved?`,
    ).toBeGreaterThan(0)

    return { label, origin: hits[0].origin, chunk: hits[0].path }
  })
}

describe('boot origins', () => {
  test.skipIf(skipWithoutPreview)(
    'requests only origins a visitor can actually reach',
    async () => {
      const offenders = (await requestOrigins())
        .filter(({ origin }) => PRIVATE_HOST.test(origin))
        .map(({ label, origin, chunk }) => `${label} → ${origin} (${chunk})`)

      // Names the variable, not just the string. "Which env var produced this" is
      // always the next question, and naming the variable gives the answer someone
      // must set.
      expect(offenders).toEqual([])
    },
  )

  // ⚠ Cross-repo contract with SahajCloud's `cors.headers` (`src/payload.config.ts` there). Every
  // registration and report rides `x-turnstile-token` cross-origin, so a preflight that omits it
  // makes the browser drop the POST unsent, SahajCloud logging only the OPTIONS — every atlas
  // submission until SahajCloud#1085, with every lane green. A preflight itself writes nothing.
  test.skipIf(skipWithoutPreview)(
    'SahajCloud lets the browser send the captcha token header',
    async () => {
      const api = (await requestOrigins()).find(({ label }) => label.includes('SahajCloud'))

      expect(api, 'no SahajCloud origin in the eager graph').toBeDefined()

      const res = await fetch(`${api!.origin}/api/user-submissions`, {
        method: 'OPTIONS',
        headers: {
          Origin: new URL(PREVIEW_URL!).origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'authorization, content-type, x-turnstile-token',
        },
      })
      const allowed = (res.headers.get('access-control-allow-headers') ?? '').toLowerCase()

      expect(res.ok, `preflight answered ${res.status}`).toBe(true)
      expect(allowed, `${api!.origin} allow-list: ${allowed}`).toContain('x-turnstile-token')
    },
  )
})
