import { describe, expect, test } from 'vitest'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Smoke test: does the deploy serve the release manifest, and the retired chunks it promises?
//
// `scripts/carry-release-assets.mjs` writes `/release-assets.json` naming every `/assets/*` file
// a version serves — its own, and the ones it carried forward so a host page open across the
// deploy can still fetch the chunks its `embed.js` names. The unit lane settles which files that
// should be. Only a deploy can say whether they are there.
//
// This does not overlap `embed.smoke.test.ts`'s crawl, and the gap is the subject. That crawl
// reaches what THIS version's `auto.js` names, so every carried file is invisible to it by
// definition — a carried chunk is one no current entry file points at any more.

/** Seconds a cached copy may be reused without asking, as the entry files' spec reads it. */
const MAX_FRESHNESS_SECONDS = 60

/** A flat, content-hashed name under `/assets/`, the only shape a release may list. */
const ASSET_PATH = /^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/

type Manifest = {
  retentionDays: number
  generatedAt: string
  assets: { path: string; shipped: string }[]
}

/**
 * The deployed manifest, fetched once and shared. Three cases read it, and `retry: 2` in the
 * smoke config would otherwise triple the round trips. Lazy rather than a `beforeAll`, so a run
 * with no preview URL skips without touching the network, and a failure is not cached — both as
 * `embed.smoke.test.ts` explains for `auto.js`.
 */
let manifest: Promise<{ type: string; cacheControl: string; body: string }> | undefined

function fetchManifest() {
  manifest ??= fetchPreviewSettled('/release-assets.json')
    .then(async (res) => {
      if (res.status !== 200) manifest = undefined

      return {
        type: res.headers.get('content-type') ?? '',
        cacheControl: res.headers.get('cache-control') ?? '',
        body: await res.text(),
      }
    })
    .catch((err) => {
      manifest = undefined
      throw err
    })

  return manifest
}

/**
 * The manifest, parsed.
 *
 * ⚠ Parsing is the existence check, not the status. `assets.not_found_handling` answers the SPA
 * shell with 200 `text/html` for a path the version does not hold, so a deploy that shipped no
 * manifest at all would answer this read with an HTML page — the lane's second invariant, and
 * the very read `carry-release-assets.mjs` has to tell apart on the first release of this file.
 */
async function parsedManifest(): Promise<Manifest> {
  const { body } = await fetchManifest()

  return JSON.parse(body) as Manifest
}

describe('release manifest', () => {
  test.skipIf(skipWithoutPreview)('is served as JSON, and revalidated', async () => {
    const { type, cacheControl } = await fetchManifest()

    expect(type).toMatch(/application\/json/i)

    // Every release replaces this file, and the NEXT build reads it off the deploy to decide
    // what to carry. A stale copy would make a release carry the wrong set.
    const maxAge = /max-age=(\d+)/i.exec(cacheControl)

    expect(maxAge, `no max-age in "${cacheControl}"`).not.toBeNull()
    expect(Number(maxAge?.[1])).toBeLessThanOrEqual(MAX_FRESHNESS_SECONDS)

    // The file sits at the output root to stay outside `/assets/*`. Inheriting that rule would
    // pin one release's asset list into every browser for a year.
    expect(cacheControl).not.toMatch(/immutable/i)
  })

  test.skipIf(skipWithoutPreview)(
    'lists this version’s assets, inside its own window',
    async () => {
      const { retentionDays, generatedAt, assets } = await parsedManifest()

      // Without this the three assertions below pass on an empty list, which is also what a
      // deploy that carried nothing and emitted nothing would look like.
      expect(assets.length).toBeGreaterThan(0)
      expect(retentionDays).toBeGreaterThan(0)

      const oldest = Date.parse(generatedAt) - retentionDays * 24 * 60 * 60 * 1000

      expect(assets.filter((asset) => !ASSET_PATH.test(asset.path))).toEqual([])
      expect(assets.filter((asset) => !(Date.parse(asset.shipped) >= oldest))).toEqual([])
    },
  )

  test.skipIf(skipWithoutPreview)('serves every chunk it carried forward', async () => {
    const { generatedAt, assets } = await parsedManifest()

    // A carried asset is one an earlier release emitted and this one did not, so its date is
    // that earlier release's. ⚠ An empty set is a legitimate state — a release that retired
    // nothing carries nothing — so this case reports what it read rather than only a verdict.
    const carried = assets.filter((asset) => asset.shipped !== generatedAt)
    const broken: string[] = []

    for (const { path } of carried) {
      const res = await fetchPreviewSettled(path).catch((err: unknown) => {
        broken.push(`${path} → ${err instanceof Error ? err.message : String(err)}`)

        return undefined
      })

      if (!res) continue

      const type = res.headers.get('content-type') ?? ''

      // Status alone proves nothing: the SPA shell answers 200 for a path the version does not
      // hold, which is exactly the failure carrying exists to remove.
      if (res.status !== 200 || /text\/html/i.test(type))
        broken.push(`${path} → ${res.status} ${type}`)
    }

    expect(broken, `${carried.length} carried of ${assets.length} listed`).toEqual([])
  })
})
