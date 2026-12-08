#!/usr/bin/env node

/**
 * Carries the previous release's `/assets/*` files into this build's output, so a host page
 * that was already open when a deploy lands can still fetch the chunks its `embed.js` names.
 *
 * A Workers version serves only its own assets, so every lazy chunk an older page asks for
 * after a deploy — the calendar, the event details, the registration flow, the map library —
 * answers the SPA shell instead, the import fails, and that part of the widget shows its error
 * panel until the visitor reloads. Cloudflare calls this version skew and documents the fix as
 * including what older pages need in each new version:
 * https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/
 *
 * ⚠ **Only `pnpm build:worker` runs this, never `pnpm build`.** `pnpm size`, `pnpm assert:maps`
 * and `pnpm check:wrangler` all read `dist/`, and each must keep reading this commit's own
 * output rather than a mixture of releases.
 *
 * ⚠ **It never fails a deploy.** An unreachable origin, a missing manifest or a file that will
 * not download leaves the build exactly as `pnpm build` wrote it. Shipping a fix for skew
 * matters more than carrying, and the first deploy finds no manifest at all.
 *
 * ⚠ **A 200 is not proof the file exists.** `assets.not_found_handling` answers the SPA shell
 * with `200 text/html` for any path the version does not hold, so both reads below check the
 * content type. Without that, this script would write an HTML page over a chunk name and
 * deploy a file that is broken rather than absent.
 */

import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { annotate } from './_ci-output.mjs'
import { MIME } from './_mime.mjs'

/**
 * One asset a release serves, at the path it serves it at.
 * @typedef {{ path: string; shipped: string }} ReleaseAsset
 */

/**
 * The slice of `fetch` this script uses. Narrow on purpose: the spec answers with a stub, and
 * standing in for a whole `Response` would be noise.
 * @typedef {(url: string) => Promise<{
 *   ok: boolean
 *   status: number
 *   headers: { get(name: string): string | null }
 *   text(): Promise<string>
 *   arrayBuffer(): Promise<ArrayBuffer>
 * }>} AssetFetch
 */

/**
 * How long a retired asset is carried. A page open for longer than this is accepted as lost:
 * the window is what bounds the asset set a version has to hold.
 *
 * shortcut: a visitor whose page has been open more than a week still loses a lazy chunk.
 * Raise this if a report of a dead panel ever names a page older than the window.
 */
const RETENTION_DAYS = 7

/** The deployed origin the manifest and the retired files are read from. */
const PRODUCTION_ORIGIN = 'https://sahajatlas.com'

/**
 * At the output root, deliberately: `/assets/*` is cached immutable for a year, and this file
 * is replaced by every release. `public/_headers` gives it `max-age=0, must-revalidate`.
 */
const MANIFEST_FILE = 'release-assets.json'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))

/** @param {unknown} error */
const reasonFor = (error) => (error instanceof Error ? error.message : String(error))

/** A flat, content-hashed name under `/assets/`, and nothing that could escape the directory. */
const ASSET_PATH = /^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/

/**
 * The manifest's own assets, as `{ path, shipped }` pairs, dropping anything malformed.
 *
 * `shipped` is **the newest release that served the file as its own build output**, not the
 * first one to ship it. A chunk's hash is stable while its content is, so the mapbox vendor
 * chunk can sit in the output for months — and a first-shipped date would then put it outside
 * the window on the very release that retires it, which is the one release a page open across
 * it needs it for.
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
 * Which of the previous release's assets this build has to carry, and which it may forget.
 *
 * An asset this build emits itself is never carried: it is already in the output, and its
 * `shipped` restarts at this release.
 *
 * @param {{ assets: ReleaseAsset[]; own: string[]; now: Date; retentionDays?: number }} options
 * @returns {ReleaseAsset[]}
 */
export function planCarry({ assets, own, now, retentionDays = RETENTION_DAYS }) {
  const ownPaths = new Set(own)
  const cutoff = now.getTime() - retentionDays * 24 * 60 * 60 * 1000

  return assets.filter((asset) => !ownPaths.has(asset.path) && Date.parse(asset.shipped) >= cutoff)
}

/**
 * The manifest this release serves: its own assets dated now, carried ones keeping their date.
 *
 * @param {{ own: string[]; carried: ReleaseAsset[]; now: Date }} options
 */
export function manifestFor({ own, carried, now }) {
  const shipped = now.toISOString()
  const assets = [...own.map((path) => ({ path, shipped })), ...carried]

  return {
    retentionDays: RETENTION_DAYS,
    generatedAt: shipped,
    assets: assets.sort((a, b) => a.path.localeCompare(b.path)),
  }
}

/**
 * Whether a response is the file its path names rather than the SPA shell standing in for it.
 *
 * Matched against `_mime.mjs`, so an extension that table does not carry is refused rather
 * than written on trust — the conservative direction, since a wrong file is worse than none.
 *
 * @param {string} path
 * @param {string | null} contentType
 */
export function servesAsExpected(path, contentType) {
  const expected = MIME[extname(path)]

  if (!expected) return false

  return (contentType ?? '').split(';')[0].trim().toLowerCase() === expected.split(';')[0]
}

async function readPreviousManifest({ origin, fetchImpl, warn }) {
  let response

  try {
    response = await fetchImpl(`${origin}/${MANIFEST_FILE}`)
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
async function download({ assets, origin, distDir, fetchImpl, warn }) {
  const written = []

  for (const asset of assets) {
    const url = `${origin}${asset.path}`

    try {
      const response = await fetchImpl(url)

      if (!response.ok) {
        warn(`${url} answered ${response.status}, so it is not carried.`)
        continue
      }

      if (!servesAsExpected(asset.path, response.headers.get('content-type'))) {
        warn(
          `${url} answered ${response.headers.get('content-type')}, not the type its name ` +
            `claims, so it is not carried.`,
        )
        continue
      }

      await writeFile(join(distDir, asset.path.slice(1)), Buffer.from(await response.arrayBuffer()))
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
 *   fetchImpl?: AssetFetch
 *   log?: (message: string) => void
 *   warn?: (message: string) => void
 * }} options
 */
export async function carryReleaseAssets({
  distDir,
  origin = PRODUCTION_ORIGIN,
  now = new Date(),
  fetchImpl = fetch,
  log = console.log,
  warn = (message) => annotate('warning', message),
}) {
  const assetsDir = join(distDir, 'assets')
  let own

  try {
    own = (await readdir(assetsDir)).map((name) => `/assets/${name}`)
  } catch {
    throw new Error(`${assetsDir} does not exist — run \`pnpm build\` before carrying.`)
  }

  const previous = await readPreviousManifest({ origin, fetchImpl, warn })
  const carried = await download({
    assets: planCarry({ assets: previous, own, now }),
    origin,
    distDir,
    fetchImpl,
    warn,
  })

  const manifest = manifestFor({ own, carried, now })

  await mkdir(distDir, { recursive: true })
  await writeFile(join(distDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`)

  log(
    `Carried ${carried.length} of ${previous.length} assets from ${origin}; ` +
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
