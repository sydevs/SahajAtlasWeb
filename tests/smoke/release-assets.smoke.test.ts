import { describe, expect, test } from 'vitest'

import { MANIFEST_FILE, RETENTION_DAYS, isSpaShell } from '../../scripts/carry-release-assets.mjs'

import { fetchPreviewSettled, skipWithoutPreview } from './_helpers/preview'

// Does the deploy serve every `/assets/*` file its release manifest promises?
// `scripts/carry-release-assets.mjs` writes `/release-assets.json` naming every such file, so a
// page open across a deploy still fetches the chunks its `embed.js` names. No entry file names a
// carried chunk, so `embed.smoke.test.ts`'s crawl cannot reach one — only a deploy can (#651).

// ⚠ Reading the WHOLE list rather than filtering to the carried ones is deliberate: that set is
// legitimately empty on a release that retired nothing, so a spec reading only those would pass
// having fetched nothing (`docs/testing.md`: a missing match is a failure, not an empty pass).

type Manifest = { generatedAt: string; assets: { path: string; shipped: string }[] }

/**
 * How many of the manifest's reads are in flight at once. ⚠ One at a time is what timed this spec
 * out: 359 listed files at the 0.2s a HEAD takes read green in 63s and ran past the 120s
 * `testTimeout` half an hour later, and the list grows with every release that retires a chunk.
 *
 * shortcut: 8 reads, raise it when a manifest takes this spec past 30s again.
 */
const READ_CONCURRENCY = 8

/**
 * The deployed manifest, parsed. ⚠ Parsing is the existence check, not the status:
 * `assets.not_found_handling` answers the SPA shell with 200 `text/html` for a path the version
 * does not hold, so a deploy that shipped no manifest answers this read with an HTML page — the
 * very read `carry-release-assets.mjs` has to tell apart on the first release of this file.
 */
async function readManifest(): Promise<Manifest> {
  const res = await fetchPreviewSettled(`/${MANIFEST_FILE}`)

  return JSON.parse(await res.text()) as Manifest
}

/** Why the deploy fails to serve `path`, or nothing when it serves it. */
async function readAsset(path: string): Promise<string | undefined> {
  // HEAD, not GET: both values read below are headers, and the whole list is several
  // megabytes of chunks. `embed.smoke.test.ts` reads bodies because the body IS its
  // frontier; nothing here crawls.
  const res = await fetchPreviewSettled(path, { method: 'HEAD' }).catch((err: unknown) => {
    return err instanceof Error ? err.message : String(err)
  })

  if (typeof res === 'string') return `${path} → ${res}`

  const type = res.headers.get('content-type')

  // Status alone proves nothing: the shell answers 200 for a path the version does not
  // hold, which is exactly the failure carrying exists to remove.
  if (res.status !== 200 || isSpaShell(type)) return `${path} → ${res.status} ${type}`

  return undefined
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
    // Held by index rather than appended, so a failure names paths in the manifest's own
    // order however the reads interleave.
    const broken = new Array<string | undefined>(assets.length)
    let next = 0

    const worker = async () => {
      for (let i = next++; i < assets.length; i = next++) {
        broken[i] = await readAsset(assets[i].path)
      }
    }

    await Promise.all(Array.from({ length: READ_CONCURRENCY }, worker))

    expect(
      broken.filter((reason): reason is string => reason !== undefined),
      `${assets.length} listed`,
    ).toEqual([])
  })
})
