import { describe, expect, it } from 'vitest'

import contract from './atlas-url-contract.json'

import { RESERVED_SLUGS, safePath } from '@/lib/shape/path'
import { ROUTE_PARAM, WORLD_ROUTE, hrefFor, mountDecision, pathHrefFor } from '@/lib/shape/routing'

/**
 * The shared canonical-URL contract — SahajCloud composes these URLs, we take them apart again.
 *
 * `atlas-url-contract.json` is byte-identical in SahajCloud (`src/lib/atlas/`), SahajAtlasWeb
 * (`src/lib/shape/`) and SahajAtlasWordpress (`tests/`), and this is our half of it. **Sync it by copying the raw file (`pnpm sync:atlas-contract`), never by
 * re-deriving the rules** — three repos independently deciding how a URL is spelled is exactly the
 * agreement that rots without anyone noticing.
 *
 * **Why this is worth a spec rather than a shared constant.** A canonical URL that does not restore
 * the view it names is the precise failure canonical URLs exist to prevent, and the two halves live
 * in different repos with different test suites. It has already happened once: SahajCloud's first
 * builder emitted `?atlas=events%2F12345` — percent-encoded, no leading slash — which our
 * `safeLoaderPath` refuses outright, so the widget would have discarded the route and silently
 * opened its default view. That was caught by hand during a review. This is the gate that catches
 * the next one.
 *
 * ⚠ **Percent-encoded and raw spellings are one route.** The URLs in the contract carry a native
 * slug percent-encoded (`encodeURI`), while `webPath` carries it raw. A parser decodes each segment
 * before matching, so both cases below expect the raw `webPath` back from the encoded URL.
 *
 * ⚠ **The refusal cases are deliberately not exercised here.** Some cases have `expected: null`,
 * which means "SahajCloud must refuse to emit a URL" — a constraint on the builder, with no URL
 * for a parser to be handed. Asserting anything about them from this side would be testing our
 * own fake. Their COUNT is pinned instead, so the file cannot quietly lose cases and still look
 * fully covered.
 */

type Case = {
  name: string
  target: { origin: string; mount: string; routing: 'query' | 'path'; landing?: string }
  webPath: string
  expected: string | null
}

const cases = contract.cases as Case[]
const emitted = cases.filter((c) => c.expected !== null)
const refused = cases.filter((c) => c.expected === null)
const EMITTED = emitted.length

/**
 * The landing route the widget would hold for a target. It arrives through the loader's
 * `safeLoaderPath`, so a value that is not a path is no landing route, as the contract says.
 */
const landingOf = (target: Case['target']) => safePath(target.landing)

/** The prefix the widget would hold for a target — the mount, minus a trailing slash. */
const prefixFor = (mount: string) => mount.replace(/\/+$/, '')

describe('the shared atlas-url-contract fixture', () => {
  it('is the version this repo was written against', () => {
    // A bump means SahajCloud changed the shape of a canonical URL. That is not a merge conflict to
    // resolve — it is a behaviour change to read before re-pinning.
    expect(contract.version).toBe(3)
  })

  it('describes a slug as Unicode letters, so it must compile with the `u` flag', () => {
    // Version 2: a slug keeps its native letters, lowercased. Without `u`, `\p{Ll}` is a literal
    // `p{Ll}` and the pattern silently matches nothing it should.
    const slug = new RegExp(contract.slugPattern, 'u')

    expect(slug.test('/bg/софия')).toBe(true)
    expect(slug.test('/de/trier/universität-trier/1998')).toBe(true)
    expect(slug.test('/am/երևան')).toBe(true)
    expect(slug.test('/Bg/софия')).toBe(false)
    expect(slug.test('/bg/%D1%81')).toBe(false)

    for (const { webPath } of emitted) if (webPath !== '/') expect(webPath).toMatch(slug)
  })

  it('agrees with us about the world list’s spelling', () => {
    expect(contract.worldRoute).toBe(WORLD_ROUTE)
  })

  it('agrees with us about the parameter name', () => {
    expect(contract.queryParam).toBe(ROUTE_PARAM)
  })

  it('reserves the words we do: RESERVED_SLUGS is reservedSegments, as a set, either way round', () => {
    // A word only one side reserves is a region that is a place on one side and a view on the
    // other. Compared in lower case, since both sides match the words case-insensitively.
    const theirs = new Set(contract.reservedSegments.map((word) => word.toLowerCase()))
    const ours = new Set([...RESERVED_SLUGS].map((word) => word.toLowerCase()))

    expect([...theirs].filter((word) => !ours.has(word))).toEqual([])
    expect([...ours].filter((word) => !theirs.has(word))).toEqual([])
    expect(theirs.size).toBe(contract.reservedSegments.length)
  })

  it('still carries every case', () => {
    expect(emitted).toHaveLength(EMITTED)
    expect(refused).toHaveLength(8)
  })
})

describe('parsing a canonical URL back into a route', () => {
  const queryCases = emitted.filter((c) => c.target.routing === 'query')
  const pathCases = emitted.filter((c) => c.target.routing === 'path')

  it('covers both routing modes, so neither can drop out unnoticed', () => {
    expect(queryCases.length).toBeGreaterThan(0)
    expect(pathCases.length).toBeGreaterThan(0)
  })

  // Exactly what the widget does on a cold load: `mountDecision` reads the route off the page's own
  // URL. It runs the parameter through `safePath`, which is where the percent-encoded form died,
  // and reads the bare page as the landing route when the target has one.
  it.each(queryCases.map((c) => [c.name, c] as const))(
    'query: %s',
    (_name, { expected, webPath, target }) => {
      const { search } = new URL(expected!)

      expect(mountDecision({ routing: 'query', search, landing: landingOf(target) }).path).toBe(
        webPath,
      )
    },
  )

  it.each(pathCases.map((c) => [c.name, c] as const))(
    'path: %s',
    (_name, { expected, webPath, target }) => {
      const { pathname, search } = new URL(expected!)
      const decision = mountDecision({
        routing: 'path',
        search,
        pathname,
        prefix: prefixFor(target.mount),
        landing: landingOf(target),
      })

      expect(decision).toMatchObject({ mode: 'path', path: webPath })
    },
  )
})

describe('composing the same URL from our side', () => {
  // The page a host serves IS its mount, so the widget composes onto it as it does on a visitor's
  // first click, and both repos produce the same string and can disagree. In path mode we build
  // the pathname. In query mode we add the parameter to whatever the mount's own query holds.
  it.each(emitted.map((c) => [c.name, c] as const))(
    '%s',
    (_name, { expected, webPath, target }) => {
      const page = `${target.origin.replace(/\/+$/, '')}${target.mount}`
      const landing = landingOf(target)

      expect(
        target.routing === 'path'
          ? pathHrefFor(page, webPath, prefixFor(target.mount), landing)
          : hrefFor(page, webPath, landing),
      ).toBe(expected)
    },
  )
})
