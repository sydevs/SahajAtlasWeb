import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import {
  carryReleaseAssets,
  manifestAssets,
  manifestFor,
  planCarry,
  servesAsExpected,
} from './carry-release-assets.mjs'

// The deploy-side half of this — that the files are really there after a release — is the smoke
// lane's (`tests/smoke/release-assets.smoke.test.ts`). What is settled here is the arithmetic a
// wrong answer in would ship a broken deploy: which assets a release carries, what its manifest
// claims, and the two reads that must not trust a 200.

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-08T12:00:00.000Z')
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString()

const roots: string[] = []

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

/** A `dist/` holding `assets` as this build's own output. */
const dist = (assets: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), 'carry-release-assets-'))
  const path = join(root, 'dist')

  roots.push(root)
  mkdirSync(join(path, 'assets'), { recursive: true })

  for (const [name, text] of Object.entries(assets)) writeFileSync(join(path, 'assets', name), text)

  return path
}

/**
 * A `fetch` answering from `routes`, and answering everything else the way the deploy does:
 * the SPA shell, `200 text/html` (`docs/testing.md`'s second smoke invariant).
 */
const stubFetch = (routes: Record<string, { body: string; type?: string; status?: number }>) => {
  const calls: string[] = []

  const fetchImpl = async (url: string) => {
    calls.push(url)

    const route = routes[new URL(url).pathname] ?? {
      body: '<!doctype html><title>Sahaj Atlas</title>',
      type: 'text/html; charset=utf-8',
    }
    const status = route.status ?? 200

    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => route.type ?? 'text/javascript; charset=utf-8' },
      text: async () => route.body,
      arrayBuffer: async () => new TextEncoder().encode(route.body).buffer,
    }
  }

  return { fetchImpl, calls }
}

const manifestOf = (path: string) =>
  JSON.parse(readFileSync(join(path, 'release-assets.json'), 'utf8'))

/**
 * ⚠ `fetchImpl` is named, not optional-by-omission: a typo in it would fall through to the real
 * `fetch`, and the unit lane never touches the network.
 */
type RunOptions = { fetchImpl: ReturnType<typeof stubFetch>['fetchImpl']; now?: Date }

const run = (path: string, options: RunOptions) => {
  const warnings: string[] = []

  return carryReleaseAssets({
    distDir: path,
    origin: 'https://sahajatlas.test',
    now: NOW,
    log: () => {},
    warn: (message: string) => warnings.push(message),
    ...options,
  }).then((manifest) => ({ manifest, warnings }))
}

describe('manifestAssets', () => {
  // The first release of this file reads a path production does not hold, and the deploy
  // answers the SPA shell with 200. Parsing is what tells that apart from a manifest.
  it('reads the SPA shell as no manifest at all', () => {
    expect(manifestAssets('<!doctype html><title>Sahaj Atlas</title>')).toBeNull()
    expect(manifestAssets(JSON.stringify({ generatedAt: ago(0) }))).toBeNull()
  })

  it('drops an entry whose path could escape the assets directory, or carries no date', () => {
    const assets = manifestAssets(
      JSON.stringify({
        assets: [
          { path: '/assets/calendar-ABC123.js', shipped: ago(1) },
          { path: '/assets/../../etc/passwd', shipped: ago(1) },
          { path: '/assets/nested/chunk.js', shipped: ago(1) },
          { path: '/embed.js', shipped: ago(1) },
          { path: '/assets/undated.js' },
        ],
      }),
    )

    expect(assets).toEqual([{ path: '/assets/calendar-ABC123.js', shipped: ago(1) }])
  })
})

describe('planCarry', () => {
  it('carries what this build no longer emits, and nothing it does', () => {
    const carried = planCarry({
      assets: [
        { path: '/assets/calendar-OLD.js', shipped: ago(1) },
        { path: '/assets/shared-SAME.js', shipped: ago(30) },
      ],
      own: ['/assets/calendar-NEW.js', '/assets/shared-SAME.js'],
      now: NOW,
    })

    expect(carried).toEqual([{ path: '/assets/calendar-OLD.js', shipped: ago(1) }])
  })

  it('forgets an asset retired longer ago than the window', () => {
    const assets = [
      { path: '/assets/inside-window.js', shipped: ago(6) },
      { path: '/assets/outside-window.js', shipped: ago(8) },
    ]

    expect(planCarry({ assets, own: [], now: NOW })).toEqual([assets[0]])
  })
})

describe('manifestFor', () => {
  // The edge case the date's meaning turns on. A chunk whose content has not changed keeps its
  // hash, so it can sit in the output for months — and the release that finally retires it is
  // the one a page open across the deploy needs it for. Dating an own asset from when it FIRST
  // shipped would put that chunk outside the window on exactly that release.
  it('dates an asset this build emits from this release, however long it has been shipping', () => {
    const { assets } = manifestFor({
      own: ['/assets/mapbox-STABLE.js'],
      carried: [{ path: '/assets/calendar-OLD.js', shipped: ago(1) }],
      now: NOW,
    })

    expect(assets).toEqual([
      { path: '/assets/calendar-OLD.js', shipped: ago(1) },
      { path: '/assets/mapbox-STABLE.js', shipped: NOW.toISOString() },
    ])

    const retired = manifestFor({ own: [], carried: assets, now: new Date(NOW.getTime() + DAY) })

    expect(planCarry({ assets: retired.assets, own: [], now: new Date(NOW.getTime() + 7 * DAY) })) //
      .toEqual([{ path: '/assets/mapbox-STABLE.js', shipped: NOW.toISOString() }])
  })

  it('states the window it was written under', () => {
    expect(manifestFor({ own: [], carried: [], now: NOW }).retentionDays).toBe(7)
  })
})

describe('servesAsExpected', () => {
  it('accepts the type a name claims and refuses the shell standing in for it', () => {
    expect(servesAsExpected('/assets/chunk-ABC.js', 'text/javascript; charset=utf-8')).toBe(true)
    expect(servesAsExpected('/assets/sheet-ABC.css', 'text/css')).toBe(true)
    expect(servesAsExpected('/assets/chunk-ABC.js', 'text/html; charset=utf-8')).toBe(false)
    expect(servesAsExpected('/assets/chunk-ABC.js', null)).toBe(false)
  })

  // Refusing is the conservative direction: a file written on trust is broken rather than absent.
  it('refuses an extension the shared table does not carry', () => {
    expect(servesAsExpected('/assets/chunk-ABC.wasm', 'application/wasm')).toBe(false)
  })
})

describe('carryReleaseAssets', () => {
  it('writes the previous release’s retired chunks beside this build’s own', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { fetchImpl } = stubFetch({
      '/release-assets.json': {
        body: JSON.stringify({
          assets: [
            { path: '/assets/calendar-OLD.js', shipped: ago(1) },
            { path: '/assets/dropped-OLD.js', shipped: ago(9) },
          ],
        }),
        type: 'application/json',
      },
      '/assets/calendar-OLD.js': { body: 'old' },
    })

    const { manifest } = await run(path, { fetchImpl })

    expect(existsSync(join(path, 'assets/calendar-OLD.js'))).toBe(true)
    expect(readFileSync(join(path, 'assets/calendar-OLD.js'), 'utf8')).toBe('old')
    expect(manifest.assets.map((asset: { path: string }) => asset.path)).toEqual([
      '/assets/calendar-NEW.js',
      '/assets/calendar-OLD.js',
    ])
    expect(manifestOf(path)).toEqual(manifest)
  })

  // The acceptance criterion a broken production must not cost: the build ships regardless.
  it('ships this build alone when the origin is unreachable, naming the cause', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { warnings, manifest } = await run(path, {
      fetchImpl: async () => {
        throw new TypeError('fetch failed')
      },
    })

    expect(manifest.assets).toEqual([
      { path: '/assets/calendar-NEW.js', shipped: NOW.toISOString() },
    ])
    expect(warnings).toEqual([
      'https://sahajatlas.test is unreachable (fetch failed), so this build carries nothing.',
    ])
  })

  it('reads a manifest the deploy does not hold as nothing to carry', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { fetchImpl, calls } = stubFetch({})
    const { warnings } = await run(path, { fetchImpl })

    expect(calls).toEqual(['https://sahajatlas.test/release-assets.json'])
    expect(warnings[0]).toContain('is not a release manifest')
  })

  // A manifest that claimed a file this version does not serve would send the next release
  // hunting for it, and tell a reader the carry had worked.
  it('never lists an asset that did not download', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { fetchImpl } = stubFetch({
      '/release-assets.json': {
        body: JSON.stringify({
          assets: [
            { path: '/assets/gone-OLD.js', shipped: ago(1) },
            { path: '/assets/shell-OLD.js', shipped: ago(1) },
          ],
        }),
        type: 'application/json',
      },
      '/assets/gone-OLD.js': { body: 'nope', status: 404 },
    })

    const { manifest, warnings } = await run(path, { fetchImpl })

    expect(existsSync(join(path, 'assets/gone-OLD.js'))).toBe(false)
    expect(existsSync(join(path, 'assets/shell-OLD.js'))).toBe(false)
    expect(manifest.assets).toEqual([
      { path: '/assets/calendar-NEW.js', shipped: NOW.toISOString() },
    ])
    expect(warnings).toEqual([
      'https://sahajatlas.test/assets/gone-OLD.js answered 404, so it is not carried.',
      'https://sahajatlas.test/assets/shell-OLD.js answered text/html; charset=utf-8, not the ' +
        'type its name claims, so it is not carried.',
    ])
  })

  it('refuses to run before a build has written the assets directory', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'carry-release-assets-')), 'dist')

    roots.push(path)

    const { fetchImpl, calls } = stubFetch({})

    await expect(run(path, { fetchImpl })).rejects.toThrow(/pnpm build/)
    expect(calls).toEqual([])
  })
})
