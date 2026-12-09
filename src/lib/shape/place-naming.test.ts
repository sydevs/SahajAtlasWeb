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
const SLUG_SURFACES = ['components/molecules/ActiveFilterChips/ActiveFilterChips.tsx'] as const

/**
 * Every module that resolves a region slug against the tree. An entry beyond these is a new
 * surface naming a place for itself — the defect this list refuses.
 *
 * Reads that produce a NAME, and must go through the rule:
 * - `hooks/use-place-name.ts` — the naming layer, which hands the node to `slugPlaceName`.
 * - `hooks/use-recovery-offer.ts`, `views/fallbacks.tsx` and `views/CalendarView/CalendarView.tsx`
 *   — each needs the node for more than its name (a route; `ownSubtitle` and the level), so none
 *   can read a name-only hook. The first two read the tree cache-only, since they render on the
 *   failures a second read would amplify.
 * - `views/nav.tsx` — feeds `NavNaming.regionNode`, which `slugPlaceName` reads through Back.
 * - `hooks/use-add-class-link.ts` — the way into the add-a-class flow names the town a venue
 *   stands in, so it needs the node's level and parent, then hands that node to `slugPlaceName`.
 *
 * Reads that produce no name at all — the tree's own mechanics:
 * - `lib/shape/country.ts` — `countryHasPrograms`, a subtree membership test.
 * - `lib/shape/hierarchy.ts` — the index itself, and `ancestorSlugs`.
 * - `lib/shape/filters.ts` — `buildRegionMatcher`, which maps a slug to its subtree's ids.
 * - `config/api/fetch.ts` — resolves the node a view-model is built from.
 * - `components/organisms/EventsList/DynamicEventsList.tsx` — the region filter's id, which each
 *   result row leaves out of its place line with the regions above it.
 */
const TREE_LOOKUPS = [
  'components/organisms/EventsList/DynamicEventsList.tsx',
  'config/api/fetch.ts',
  'hooks/use-add-class-link.ts',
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

describe('the region-name lookup has one owner', () => {
  // Eight surfaces each wrapped the raw lookup in an arrow of their own to hand it to a rule.
  // `use-locale.ts` already owned the guarded `languageLabel`, so it owns `countryName` too, and
  // nothing else touches the instance — which refuses the arrows and the older defect behind
  // them, a module reading a region LABEL out of the lookup instead of handing the function on.
  const owner = 'hooks/use-locale.ts'

  // A detector that stopped matching would make the sweep below pass by vacuum.
  it('matches the owner it excludes', () => {
    expect(count(REGION_NAMES, readSourceWithoutComments(owner))).toBeGreaterThan(0)
  })

  it('is read in no other module', () => {
    const callers = sources.filter(
      (path) => path !== owner && count(REGION_NAMES, readSourceWithoutComments(path)) > 0,
    )

    expect(callers).toEqual([])
  })
})

describe('resolving a region slug against the tree is a closed list', () => {
  const lookups = sources.filter((path) => count(TREE_LOOKUP, readSourceWithoutComments(path)) > 0)

  it('is exactly the modules with a reason to', () => {
    expect(lookups.sort()).toEqual([...TREE_LOOKUPS].sort())
  })
})
