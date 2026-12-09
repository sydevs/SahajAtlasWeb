import { describe, expect, test } from 'vitest'

import { MANIFEST_FILE, RETENTION_DAYS, isSpaShell } from '../../scripts/carry-release-assets.mjs'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Smoke test: does the deploy serve every `/assets/*` file its release manifest promises?
//
// `scripts/carry-release-assets.mjs` writes `/release-assets.json` naming every such file a
// version serves — its own, and the ones it carried forward so a host page open across the
// deploy can still fetch the chunks its `embed.js` names. The unit lane settles which files
// those should be, and the manifest's `public/_headers` rule. Only a deploy can say whether
// they are all there, which is #651's first acceptance criterion.
//
// This does not overlap `embed.smoke.test.ts`'s crawl, and the gap is the subject: a carried
// chunk is one no current entry file names, so that crawl cannot reach it.
//
// ⚠ Reading the WHOLE list rather than filtering to the carried ones is deliberate. The carried
// set is legitimately empty on a release that retired nothing, so a spec that read only those
// would pass having fetched nothing — `docs/testing.md`'s "a missing match is a failure, not an
// empty pass".

type Manifest = { generatedAt: string; assets: { path: string; shipped: string }[] }

/**
 * The deployed manifest, parsed.
 *
 * ⚠ Parsing is the existence check, not the status. `assets.not_found_handling` answers the SPA
 * shell with 200 `text/html` for a path the version does not hold, so a deploy that shipped no
 * manifest answers this read with an HTML page — the lane's second invariant, and the very read
 * `carry-release-assets.mjs` has to tell apart on the first release of this file.
 */
async function readManifest(): Promise<Manifest> {
  const res = await fetchPreviewSettled(`/${MANIFEST_FILE}`)

  return JSON.parse(await res.text()) as Manifest
}

describe('release manifest', () => {
  test.skipIf(skipWithoutPreview)('drops nothing older than its own window', async () => {
    const { generatedAt, assets } = await readManifest()

    // Without this the assertion below passes on an empty list, which is also what a deploy
    // that shipped a manifest naming nothing would look like.
    expect(assets.length).toBeGreaterThan(0)

    const oldest = Date.parse(generatedAt) - RETENTION_DAYS * 24 * 60 * 60 * 1000

    expect(assets.filter((asset) => !(Date.parse(asset.shipped) >= oldest))).toEqual([])
  })

  test.skipIf(skipWithoutPreview)('serves every file it lists', async () => {
    const { assets } = await readManifest()
    const broken: string[] = []

    for (const { path } of assets) {
      // HEAD, not GET: both values asserted below are headers, and the whole list is several
      // megabytes of chunks. `embed.smoke.test.ts` reads bodies because the body IS its
      // frontier; nothing here crawls.
      const res = await fetchPreviewSettled(path, { method: 'HEAD' }).catch((err: unknown) => {
        broken.push(`${path} → ${err instanceof Error ? err.message : String(err)}`)

        return undefined
      })

      if (!res) continue

      const type = res.headers.get('content-type')

      // Status alone proves nothing: the shell answers 200 for a path the version does not
      // hold, which is exactly the failure carrying exists to remove.
      if (res.status !== 200 || isSpaShell(type)) broken.push(`${path} → ${res.status} ${type}`)
    }

    expect(broken, `${assets.length} listed`).toEqual([])
  })
})
