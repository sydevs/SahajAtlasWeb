import { describe, expect, test } from 'vitest'

import { auditBridge } from '../../scripts/assert-classic-bridge.mjs'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Does the deploy serve the file a host installs? A host installs `auto.js`, a classic-script
// bridge that starts `loader.js`, which fetches `embed.js` on demand (#149), so the crawl below
// starts there rather than at the widget: a broken embed beside a healthy standalone page would
// otherwise pass a green Smoke check (issue #99). Fetch-level only, by design (`docs/testing.md`).

/**
 * `auto.js`, fetched once and shared: two specs need the same body, and `retry: 2` in the smoke
 * config would otherwise triple the round trips. Lazy rather than a `beforeAll`, so a run with no
 * preview URL skips without touching the network. A failure is not cached — the preview was
 * published seconds earlier, and re-awaiting a settled rejection would defeat the retry.
 */
let embed: Promise<{ status: number; body: string }> | undefined

function fetchEmbed() {
  embed ??= fetchPreviewSettled('/auto.js')
    .then(async (res) => {
      if (res.status !== 200) embed = undefined

      return { status: res.status, body: await res.text() }
    })
    .catch((err) => {
      embed = undefined
      throw err
    })

  return embed
}

async function crawlFromLoader() {
  const { body } = await fetchEmbed()

  // `auto.js`, `loader.js` and `embed.js` are unhashed and mutable while the chunks they name are
  // hashed, so a stale copy can request names the deploy no longer contains. This spec catches the
  // deploy-side half: a loader published without the graph behind it.

  // Transitive, not one level deep, and matching every relative `.js` literal rather than only the
  // static-import shape: the whole widget sits behind one dynamic import, and a one-level crawl
  // stopped covering the calendar, registration and share chunks when those moved behind
  // `React.lazy` (issue #96). Backticks matter too — rolldown minifies a dynamic specifier to one.
  const RELATIVE_JS = /["'`](\.\/[^"'`]+\.js)["'`]/g
  // Chunks reference each other relative to their own directory. `embed.js` sits at
  // the root and points into `./assets/`. Everything under `assets/` points at its
  // siblings.
  const resolveFrom = (path: string, spec: string) =>
    `${path.slice(0, path.lastIndexOf('/'))}/${spec.replace(/^\.\//, '')}`

  // Status alone proves nothing here. The SPA fallback answers `/* /index.html
  // 200`, so a missing chunk also answers 200 as the shell. A check on
  // `res.status` would pass for exactly the failure this spec exists to catch. The
  // content type is what tells a real chunk apart from the fallback HTML.
  const broken: string[] = []
  const seen = new Set<string>()
  const queue = ['/auto.js']
  const bodies = new Map<string, string>([['/auto.js', body]])

  const read = async (path: string) => {
    // Uses GET, not HEAD: the body serves both as the assertion and as the next frontier to crawl,
    // and the whole deploy is roughly 440 KiB gzipped. The lane's settle budget is one absolute
    // deadline, so reading each chunk through it in turn costs no more wall clock than batching.
    const res = await fetchPreviewSettled(path).catch((err: unknown) => {
      // A dropped connection is the settling edge `fetchPreviewSettled` waits out and has
      // no answer to hand back, so the path is named here instead.
      broken.push(`${path} → ${err instanceof Error ? err.message : String(err)}`)

      return undefined
    })

    if (!res) return

    const type = res.headers.get('content-type') ?? ''

    if (res.status === 200 && /javascript|ecmascript/i.test(type)) {
      bodies.set(path, await res.text())
      queue.push(path)

      return
    }

    broken.push(`${path} → ${res.status} ${type}`)
  }

  while (queue.length) {
    const path = queue.pop() as string
    const source = bodies.get(path)

    if (!source) continue

    for (const [, spec] of source.matchAll(RELATIVE_JS)) {
      const next = resolveFrom(path, spec)

      if (seen.has(next)) continue

      seen.add(next)
      await read(next)
    }
  }

  return { seen: [...seen], broken }
}

describe('embed bundle', () => {
  // Wix executes `auto.js` as a classic script, where one `import` stops everything before
  // a line of ours runs. The build gate reads `dist/`; this reads the bytes hosts get,
  // including production's, which alone carry the Sentry debug-ID snippet.
  test.skipIf(skipWithoutPreview)(
    'serves auto.js as a bridge that runs as a classic script',
    async () => {
      const { status, body } = await fetchEmbed()

      expect(status).toBe(200)
      expect(auditBridge(body)).toEqual([])
    },
  )

  test.skipIf(skipWithoutPreview)('serves loader.js as a loader, not as the widget', async () => {
    const res = await fetchPreviewSettled('/loader.js')
    const body = await res.text()

    expect(res.status).toBe(200)
    expect(body.length).toBeGreaterThan(0)

    // Two markers together show the file is the loader, not an SPA-fallback HTML page
    // served with a 200. A bare status check misses that failure mode. This spec
    // learned that lesson the hard way.
    expect(body).toContain('sahaj-atlas')
    expect(body).toContain('embed.js')

    // The whole split depends on this seam, checked against the deployed artifact rather than only
    // in the build: a static import here would stop the loader being a loader, and every host would
    // pay the full payload on every page view again, with nothing else noticing.
    expect(body).toMatch(/import\(/)

    // A loader that is not small is not a loader. This limit is generous enough to
    // survive a minifier change, and tight enough that the widget graph could not
    // hide inside it.
    expect(body.length).toBeLessThan(20_000)
  })

  test.skipIf(skipWithoutPreview)('serves every chunk the loader can reach', async () => {
    const { seen, broken } = await crawlFromLoader()

    expect(seen.length).toBeGreaterThan(0)

    expect(broken).toEqual([])
  })
})
