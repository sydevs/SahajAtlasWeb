import { describe, expect, it } from 'vitest'

import { readSource, readSourceWithoutComments, sourceFiles } from '@/test-support/source-tree'

// The closed-list half of the place-naming family (#572). `country.test.ts` holds what
// `placeName` and `slugPlaceName` ANSWER; this holds who may ask.
//
// Five surfaces resolved a place's name for themselves before #565, and four more before this —
// each reading one rung of the ladder and stopping, so a country read "United Kingdom" on its
// own page, SahajCloud's own name in the calendar's title, and "gb" in a filter chip. Nothing
// failed, in any lane, for either round. These three lists are what fails now.
//
// DESIGN_SYSTEM.md § Derived display strings points here as the authority on the lists.

// `mocks/` builds the demo atlas rather than rendering it, so it names no place for a visitor.
const sources = sourceFiles({ includeDeclarations: false, includeGeneratedTypes: false }).filter(
  (path) => !path.startsWith('mocks/'),
)

/**
 * The surfaces that hold a region slug and no place. Each must read the one layer rather than
 * resolve a name itself — the assertion per surface issue #572 asks for.
 */
const SLUG_SURFACES = [
  'components/molecules/ActiveFilterChips/ActiveFilterChips.tsx',
  'components/organisms/FilterMenus/FilterMenus.tsx',
  'components/organisms/WhereFilter/WhereFilter.tsx',
  'views/CalendarView/CalendarView.tsx',
] as const

/**
 * Every module that resolves a region slug against the tree. A tenth entry is a new surface
 * naming a place for itself — the defect this list refuses.
 *
 * Reads that produce a NAME, and must go through the rule:
 * - `hooks/use-place-name.ts` — the naming layer, which hands the node to `slugPlaceName`.
 * - `hooks/use-recovery-offer.ts` and `views/fallbacks.tsx` — both need the node for more than
 *   its name (a route; `ownSubtitle` and the level), so neither can read a name-only hook. Both
 *   read the tree cache-only, since they render on the failures a second read would amplify.
 * - `views/nav.tsx` — feeds `NavNaming.regionNode`, which `slugPlaceName` reads through Back.
 *
 * Reads that produce no name at all — the tree's own mechanics:
 * - `views/CalendarView/CalendarView.tsx` — the route to the place's own list.
 * - `lib/shape/country.ts` — `countryHasPrograms`, a subtree membership test.
 * - `lib/shape/hierarchy.ts` — the index itself, and `ancestorSlugs`.
 * - `lib/shape/filters.ts` — `buildRegionMatcher`, which maps a slug to its subtree's ids.
 * - `config/api/fetch.ts` — resolves the node a view-model is built from.
 */
const TREE_LOOKUPS = [
  'config/api/fetch.ts',
  'hooks/use-place-name.ts',
  'hooks/use-recovery-offer.ts',
  'lib/shape/country.ts',
  'lib/shape/filters.ts',
  'lib/shape/hierarchy.ts',
  'views/CalendarView/CalendarView.tsx',
  'views/fallbacks.tsx',
  'views/nav.tsx',
]

// `Intl.DisplayNames({ type: 'region' })`, under either name the app gives it.
const REGION_NAMES = /\b(?:regionNames|countryNames)\.of\(/g
// The one shape any caller may write: an arrow whose whole body is the lookup, so the module
// hands the lookup on and never reads a label out of it. The annotated form `useCallback` needs
// and the hook's own wrapped line both match; a bound result does not.
const HANDED_ON = /=>\s*(?:regionNames|countryNames)\.of\(/g
// Both spellings of a slug lookup against the tree. `.slug ===` is what a surface copies from
// its neighbour; `bySlug.get` is what `lib/` reaches for, and a list blind to it would miss the
// more idiomatic of the two.
const TREE_LOOKUP = /\.slug ===|\bbySlug\.get\(/g

// `String.match` resets a global regex's `lastIndex`; `.test` carries it from one file to the
// next, which made an earlier version of this file order-dependent and able to drop a caller in
// silence.
const count = (pattern: RegExp, source: string) => source.match(pattern)?.length ?? 0

describe('a slug surface reads the naming layer', () => {
  it.each(SLUG_SURFACES)('%s imports usePlaceName', (path) => {
    expect(readSource(path)).toContain("from '@/hooks/use-place-name'")
  })

  it('and resolves no name of its own', () => {
    for (const path of SLUG_SURFACES) {
      const reads = count(REGION_NAMES, readSourceWithoutComments(path))

      expect({ path, reads }).toEqual({ path, reads: 0 })
    }
  })
})

describe('a region name lookup is passed to a rule, never read for a label', () => {
  // `use-locale.ts` owns the instances and its own guarded `languageLabel`, which is a language
  // rather than a place.
  const callers = sources.filter(
    (path) =>
      path !== 'hooks/use-locale.ts' && count(REGION_NAMES, readSourceWithoutComments(path)) > 0,
  )

  // A vacuous pass would be the quietest way for this to stop holding.
  it('finds the call sites it is about', () => {
    expect(callers.length).toBeGreaterThan(5)
  })

  it.each(callers)('%s only ever hands the lookup on', (path) => {
    const source = readSourceWithoutComments(path)
    const calls = count(REGION_NAMES, source)
    const handedOn = count(HANDED_ON, source)

    expect({ path, calls, handedOn }).toEqual({ path, calls, handedOn: calls })
  })
})

describe('resolving a region slug against the tree is a closed list', () => {
  const lookups = sources.filter((path) => count(TREE_LOOKUP, readSourceWithoutComments(path)) > 0)

  it('is exactly the modules with a reason to', () => {
    expect(lookups.sort()).toEqual([...TREE_LOOKUPS].sort())
  })
})
