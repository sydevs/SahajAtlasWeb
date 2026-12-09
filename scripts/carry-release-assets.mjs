#!/usr/bin/env node

/**
 * Carries the previous release's `/assets/*` files into this build's output, so a host page that
 * was already open when a deploy lands can still fetch the chunks its `embed.js` names.
 *
 * A Workers version serves only its own assets, so every lazy chunk an older page asks for after
 * a deploy — the calendar, the event details, registration, share, the map library — answers the
 * SPA shell instead, and the import fails. Cloudflare calls this version skew and documents the
 * fix as including what older pages need in each new version:
 * https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/
 *
 * ⚠ **Only `pnpm build:worker` runs this, never `pnpm build`.** What that buys, and the three
 * things carrying does not cover, are in `docs/rules/deployment.md` § "Version skew".
 */

import { readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { annotate } from './_ci-output.mjs'

/** @typedef {{ path: string; shipped: string }} ReleaseAsset */

/**
 * The slice of `fetch` this script uses. Narrow on purpose, so a spec can answer with a stub.
 *
 * @typedef {(url: string, init?: { signal?: AbortSignal }) => Promise<{
 *   ok: boolean
 *   status: number
 *   headers: { get(name: string): string | null }
 *   text(): Promise<string>
 *   arrayBuffer(): Promise<ArrayBuffer>
 * }>} AssetFetch
 */

/**
 * How long a retired asset is carried. The window is what bounds the asset set a version holds.
 *
 * shortcut: a visitor whose page has been open more than a week still loses a lazy chunk.
 * Raise this if a report of a dead panel ever names a page older than the window.
 */
export const RETENTION_DAYS = 7

/**
 * ⚠ Unhashed, at the output root. `/assets/*` is cached immutable for a year, and the next build
 * reads this file off the deploy, so a stale copy would make a release carry the wrong set.
 * `public/_headers` is what keeps it revalidated, and `carry-release-assets.test.ts` pins that.
 */
export const MANIFEST_FILE = 'release-assets.json'

const PRODUCTION_ORIGIN = 'https://sahajatlas.com'

/**
 * ⚠ Bounds on the network, because a `fetch` carries no deadline of its own. Without them a
 * stalled origin holds the deploy until the platform kills it — the one failure the
 * warn-and-ship path below cannot catch, since nothing is thrown. Per read, the smoke lane's
 * figure; over the whole carry, one wall clock, as `SETTLE_BUDGET_MS` is for that lane.
 */
const READ_TIMEOUT_MS = 10_000
const CARRY_BUDGET_MS = 120_000

/** A flat, content-hashed name under `/assets/`, and nothing that could escape the directory. */
const ASSET_PATH = /^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))

/** @param {unknown} error */
const reasonFor = (error) => (error instanceof Error ? error.message : String(error))

/**
 * Whether a response is the SPA shell standing in for a file the version does not hold.
 *
 * `assets.not_found_handling` answers it with `200 text/html` for any such path, so a status
 * alone would have a release write an HTML page over a chunk name — broken rather than absent.
 *
 * @param {string | null} contentType
 */
export const isSpaShell = (contentType) => /text\/html/i.test(contentType ?? '')

/**
 * The manifest's assets, dropping anything malformed.
 *
 * @param {string} text
 * @returns {ReleaseAsset[] | null} `null` where the body is not a manifest at all.
 */
export function manifestAssets(text) {
  let parsed

  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }

  if (!Array.isArray(parsed?.assets)) return null

  return parsed.assets.filter(
    (asset) =>
      typeof asset?.path === 'string' &&
      ASSET_PATH.test(asset.path) &&
      Number.isFinite(Date.parse(asset?.shipped)),
  )
}

/**
 * Which of the previous release's assets this build has to carry.
 *
 * An asset this build emits itself is never carried: it is in the output already, and its date
 * restarts at this release.
 *
 * @param {{ assets: ReleaseAsset[]; own: string[]; now: Date }} options
 * @returns {ReleaseAsset[]}
 */
export function planCarry({ assets, own, now }) {
  const ownPaths = new Set(own)
  const cutoff = now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000

  return assets.filter((asset) => !ownPaths.has(asset.path) && Date.parse(asset.shipped) >= cutoff)
}

/**
 * The manifest this release serves: its own assets dated now, carried ones keeping their date.
 *
 * ⚠ **The date is the newest release that EMITTED the file, never the first one to ship it.** A
 * chunk's hash is stable while its content is, so a vendor chunk can sit in the output for
 * months — and a first-shipped date would put it outside the window on the one release a page
 * open across the deploy needs it for, which is the release that retires it.
 *
 * @param {{ own: string[]; carried: ReleaseAsset[]; now: Date }} options
 */
export function manifestFor({ own, carried, now }) {
  const shipped = now.toISOString()

  return {
    generatedAt: shipped,
    assets: [...own.map((path) => ({ path, shipped })), ...carried].sort((a, b) =>
      a.path.localeCompare(b.path),
    ),
  }
}

/** @param {AssetFetch} fetchImpl */
const read = (fetchImpl, url) => fetchImpl(url, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) })

async function readPreviousManifest({ origin, fetchImpl, warn }) {
  let response

  try {
    response = await read(fetchImpl, `${origin}/${MANIFEST_FILE}`)
  } catch (error) {
    warn(`${origin} is unreachable (${reasonFor(error)}), so this build carries nothing.`)
    return []
  }

  if (!response.ok) {
    warn(`${origin}/${MANIFEST_FILE} answered ${response.status}, so this build carries nothing.`)
    return []
  }

  const assets = manifestAssets(await response.text())

  if (!assets) {
    warn(
      `${origin}/${MANIFEST_FILE} is not a release manifest — the deploy serves the SPA shell ` +
        `for a path it does not hold, which is what the first release of this file reads. ` +
        `This build carries nothing.`,
    )
    return []
  }

  return assets
}

/** @returns the assets actually written, so the manifest never claims a file that failed. */
async function download({ assets, origin, distDir, fetchImpl, warn, deadline }) {
  const written = []

  for (const [index, asset] of assets.entries()) {
    if (Date.now() > deadline) {
      warn(
        `The carry budget ran out, so ${assets.length - index} of the ` +
          `previous release's assets are not carried.`,
      )
      break
    }

    const url = `${origin}${asset.path}`

    try {
      const response = await read(fetchImpl, url)
      const type = response.headers.get('content-type')

      if (!response.ok) {
        warn(`${url} answered ${response.status}, so it is not carried.`)
        continue
      }

      if (isSpaShell(type)) {
        warn(`${url} answered ${type}, the SPA shell rather than the file, so it is not carried.`)
        continue
      }

      // ⚠ `wx`, so the write fails rather than replacing anything already at that path. A
      // carried asset is by definition one this build did not emit, so a name that is taken —
      // by a file the `own` filter rejected, or by a symlink planted in the output — is a
      // disagreement to report, not a file to overwrite through.
      await writeFile(
        join(distDir, asset.path.slice(1)),
        Buffer.from(await response.arrayBuffer()),
        {
          flag: 'wx',
        },
      )
      written.push(asset)
    } catch (error) {
      warn(`${url} failed to download (${reasonFor(error)}), so it is not carried.`)
    }
  }

  return written
}

/**
 * @param {{
 *   distDir: string
 *   origin?: string
 *   now?: Date
 *   budgetMs?: number
 *   fetchImpl?: AssetFetch
 *   log?: (message: string) => void
 *   warn?: (message: string) => void
 * }} options
 */
export async function carryReleaseAssets({
  distDir,
  origin = PRODUCTION_ORIGIN,
  now = new Date(),
  budgetMs = CARRY_BUDGET_MS,
  fetchImpl = fetch,
  log = console.log,
  warn = (message) => annotate('warning', message),
}) {
  const assetsDir = join(distDir, 'assets')
  let entries

  try {
    entries = await readdir(assetsDir, { withFileTypes: true })
  } catch {
    throw new Error(`${assetsDir} does not exist — run \`pnpm build\` before carrying.`)
  }

  // Anything the reading side would refuse is reported here rather than published into a
  // manifest the next build silently drops it from. `readdir` lists directories too, and the
  // path shape is the same one `manifestAssets` enforces.
  const own = []

  for (const entry of entries) {
    const path = `/assets/${entry.name}`

    if (!entry.isFile()) warn(`${path} is not a file, so no release can carry it.`)
    else if (!ASSET_PATH.test(path))
      warn(`${path} is not a flat, content-hashed name, so no release can carry it.`)
    else own.push(path)
  }

  const plan = planCarry({
    assets: await readPreviousManifest({ origin, fetchImpl, warn }),
    own,
    now,
  })
  const carried = await download({
    assets: plan,
    origin,
    distDir,
    fetchImpl,
    warn,
    deadline: Date.now() + budgetMs,
  })

  const manifest = manifestFor({ own, carried, now })

  await writeFile(join(distDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`)

  log(
    `Carried ${carried.length} of ${plan.length} retired assets from ${origin}; ` +
      `/${MANIFEST_FILE} lists ${manifest.assets.length} (${own.length} this build's own).`,
  )

  return manifest
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const originFlag = process.argv.indexOf('--origin')

  await carryReleaseAssets({
    distDir: join(SCRIPT_DIR, '../dist'),
    ...(originFlag === -1 ? {} : { origin: process.argv[originFlag + 1] }),
  })
}
