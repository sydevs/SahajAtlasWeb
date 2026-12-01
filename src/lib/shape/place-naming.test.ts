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
// DESIGN_SYSTEM.md § Derived display strings holds the convention and the family inventory.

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
 * Every module that resolves a region slug against the cached tree, and what it does with the
 * node. A sixth entry is a new surface naming a place for itself — the defect this list refuses.
 */
const TREE_LOOKUPS: Record<string, string> = {
  // The naming layer itself.
  'hooks/use-place-name.ts': 'reads the node and hands its name to `slugPlaceName`',
  // Cache-only, because both render on the failures a second read would amplify.
  'hooks/use-recovery-offer.ts': 'hands the node to `slugPlaceName` for the offer it names',
  'views/fallbacks.tsx': 'hands the node to `pageHeader`',
  'views/nav.tsx': "feeds `NavNaming.regionName`, which `slugPlaceName` reads through Back's label",
  // Not a naming read at all: the route to the place's own list.
  'views/CalendarView/CalendarView.tsx': "resolves the route to the place's list, never its name",
}

// `Intl.DisplayNames({ type: 'region' })`, under either name the app gives it.
const REGION_NAMES = /\b(?:regionNames|countryNames)\.of\(/g
// The one shape any caller may write: an arrow whose whole body is the lookup, so the module
// hands the lookup on and never reads a label out of it. The annotated form `useCallback` needs
// and the hook's own wrapped line both match; a bound result does not.
const HANDED_ON = /=>\s*(?:regionNames|countryNames)\.of\(/g

describe('a slug surface reads the naming layer', () => {
  it.each(SLUG_SURFACES)('%s imports usePlaceName', (path) => {
    expect(readSource(path)).toContain("from '@/hooks/use-place-name'")
  })

  it('and resolves no name of its own', () => {
    for (const path of SLUG_SURFACES) {
      const source = readSourceWithoutComments(path)

      expect({ path, reads: REGION_NAMES.test(source) }).toEqual({ path, reads: false })
      REGION_NAMES.lastIndex = 0
    }
  })
})

describe('a region name lookup is passed to a rule, never read for a label', () => {
  // `use-locale.ts` owns the instances and its own guarded `languageLabel`, which is a
  // language rather than a place.
  const callers = sources.filter(
    (path) => path !== 'hooks/use-locale.ts' && REGION_NAMES.test(readSourceWithoutComments(path)),
  )

  // A vacuous pass would be the quietest way for this to stop holding.
  it('finds the call sites it is about', () => {
    expect(callers.length).toBeGreaterThan(5)
  })

  it.each(callers)('%s only ever hands the lookup on', (path) => {
    const source = readSourceWithoutComments(path)
    const calls = source.match(REGION_NAMES)?.length ?? 0
    const handedOn = source.match(HANDED_ON)?.length ?? 0

    expect({ path, calls, handedOn }).toEqual({ path, calls, handedOn: calls })
  })
})

describe('resolving a region slug against the tree is a closed list', () => {
  const lookups = sources.filter((path) => /\.slug ===/.test(readSourceWithoutComments(path)))

  it('is exactly the modules with a reason to', () => {
    expect(lookups.toSorted()).toEqual(Object.keys(TREE_LOOKUPS).toSorted())
  })
})
