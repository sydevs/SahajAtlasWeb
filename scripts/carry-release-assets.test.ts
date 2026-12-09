import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { readRepoSource } from '../src/test-support/repo-source'

import {
  MANIFEST_FILE,
  carryReleaseAssets,
  isSpaShell,
  manifestAssets,
  manifestFor,
  planCarry,
} from './carry-release-assets.mjs'

// The deploy-side half of this — that the files are really there after a release — is the smoke
// lane's (`tests/smoke/release-assets.smoke.test.ts`). What is settled here is the arithmetic a
// wrong answer in would ship a broken deploy: which assets a release carries, what its manifest
// claims, and the reads that must not trust a 200.

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-08T12:00:00.000Z')
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString()

const roots: string[] = []

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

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
  const signals: (AbortSignal | undefined)[] = []

  const fetchImpl = async (url: string, init?: { signal?: AbortSignal }) => {
    calls.push(url)
    signals.push(init?.signal)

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

  return { fetchImpl, calls, signals }
}

const manifestOf = (path: string) => JSON.parse(readFileSync(join(path, MANIFEST_FILE), 'utf8'))

/**
 * ⚠ `fetchImpl` is named, not optional-by-omission: a typo in it would fall through to the real
 * `fetch`, and the unit lane never touches the network.
 */
type RunOptions = {
  fetchImpl: ReturnType<typeof stubFetch>['fetchImpl']
  now?: Date
  budgetMs?: number
}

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
})

describe('isSpaShell', () => {
  it('tells the shell from a file, whatever type the file is', () => {
    expect(isSpaShell('text/html; charset=utf-8')).toBe(true)
    expect(isSpaShell('text/javascript; charset=utf-8')).toBe(false)
    expect(isSpaShell('font/woff2')).toBe(false)
    expect(isSpaShell(null)).toBe(false)
  })
})

describe('carryReleaseAssets', () => {
  it('writes the previous release’s retired chunks beside this build’s own', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { fetchImpl, signals } = stubFetch({
      [`/${MANIFEST_FILE}`]: {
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

    // Every read carries a deadline. A `fetch` has none of its own, so without this a stalled
    // origin holds the deploy open rather than taking the warn-and-ship path below.
    expect(signals.every((signal) => signal instanceof AbortSignal)).toBe(true)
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

    expect(calls).toEqual([`https://sahajatlas.test/${MANIFEST_FILE}`])
    expect(warnings[0]).toContain('is not a release manifest')
  })

  // A manifest that claimed a file this version does not serve would send the next release
  // hunting for it, and tell a reader the carry had worked.
  it('never lists an asset that did not download', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { fetchImpl } = stubFetch({
      [`/${MANIFEST_FILE}`]: {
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
      'https://sahajatlas.test/assets/shell-OLD.js answered text/html; charset=utf-8, the SPA ' +
        'shell rather than the file, so it is not carried.',
    ])
  })

  // The budget is the other half of the per-read deadline: a slow origin that answers every
  // read just under it would otherwise add unbounded wall clock to every deploy.
  it('stops carrying once the budget is spent, and ships what it has', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const { fetchImpl, calls } = stubFetch({
      [`/${MANIFEST_FILE}`]: {
        body: JSON.stringify({ assets: [{ path: '/assets/calendar-OLD.js', shipped: ago(1) }] }),
        type: 'application/json',
      },
      '/assets/calendar-OLD.js': { body: 'old' },
    })

    const { manifest, warnings } = await run(path, { fetchImpl, budgetMs: -1 })

    expect(calls).toEqual([`https://sahajatlas.test/${MANIFEST_FILE}`])
    expect(existsSync(join(path, 'assets/calendar-OLD.js'))).toBe(false)
    expect(manifest.assets).toEqual([
      { path: '/assets/calendar-NEW.js', shipped: NOW.toISOString() },
    ])
    expect(warnings[0]).toMatch(/budget ran out, so 1 of the previous release/)
  })

  // The reading side refuses these, so publishing one would have the next build drop it with
  // nothing said anywhere.
  it('reports an asset no release could carry, and leaves it out', async () => {
    const path = dist({ 'calendar-NEW.js': 'new', '.hidden.js': 'x' })

    mkdirSync(join(path, 'assets/nested'))

    const { fetchImpl } = stubFetch({})
    const { manifest, warnings } = await run(path, { fetchImpl })

    expect(manifest.assets).toEqual([
      { path: '/assets/calendar-NEW.js', shipped: NOW.toISOString() },
    ])
    expect(warnings).toContain('/assets/nested is not a file, so no release can carry it.')
    expect(warnings).toContain(
      '/assets/.hidden.js is not a flat, content-hashed name, so no release can carry it.',
    )
  })

  // The `own` filter rejects a name that is not a plain file, so a manifest naming it reaches
  // the download — and a plain write would follow a symlink straight out of the output.
  it('never writes through a name already taken in the output', async () => {
    const path = dist({ 'calendar-NEW.js': 'new' })
    const outside = join(path, '..', 'outside.js')

    writeFileSync(outside, 'untouched')
    symlinkSync(outside, join(path, 'assets/decoy.js'))

    const { fetchImpl } = stubFetch({
      [`/${MANIFEST_FILE}`]: {
        body: JSON.stringify({ assets: [{ path: '/assets/decoy.js', shipped: ago(1) }] }),
        type: 'application/json',
      },
      '/assets/decoy.js': { body: 'carried' },
    })

    const { manifest, warnings } = await run(path, { fetchImpl })

    expect(readFileSync(outside, 'utf8')).toBe('untouched')
    expect(manifest.assets).toEqual([
      { path: '/assets/calendar-NEW.js', shipped: NOW.toISOString() },
    ])
    expect(
      warnings.some((warning) => warning.includes('/assets/decoy.js failed to download')),
    ).toBe(true)
  })

  it('refuses to run before a build has written the assets directory', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'carry-release-assets-')), 'dist')
    const { fetchImpl, calls } = stubFetch({})

    roots.push(path)

    await expect(run(path, { fetchImpl })).rejects.toThrow(/pnpm build/)
    expect(calls).toEqual([])
  })
})

// `public/_headers` is inert text until Cloudflare reads it out of a build output, and the
// pairing with this script is what nothing else holds: the manifest's whole job is to be read
// fresh off the deploy by the NEXT build, and the platform default measured on this host is
// `max-age=14400` (#148). A rename that moved the file and not the rule would leave a release
// carrying a set up to four hours stale, and only the post-deploy lane could see it.
describe('the rule public/_headers must carry for it', () => {
  const block = new RegExp(
    `^/${MANIFEST_FILE.replace(/\./g, '\\.')}\\n((?:[ \\t]+\\S+:.*\\n)+)`,
    'm',
  ).exec(readRepoSource('public/_headers'))

  it('revalidates, and never inherits the immutable year', () => {
    expect(block, `no rule for /${MANIFEST_FILE} in public/_headers`).not.toBeNull()

    const headers = block?.[1] ?? ''
    const maxAge = /max-age=(\d+)/i.exec(headers)

    expect(maxAge, `no max-age in "${headers.trim()}"`).not.toBeNull()
    expect(Number(maxAge?.[1])).toBe(0)
    expect(headers).toMatch(/must-revalidate/i)
    expect(headers).not.toMatch(/immutable/i)
  })
})
