import { describe, expect, it } from 'vitest'

import { readRepoSource } from '@/test-support/repo-source'

// ⚠ Reads the SOURCE: the defect is in the wiring, which no pure spec sees (`docs/testing.md`).
// `useLocale()` offers a resolved tag and a base subtag, both `string`, so `sortEvents` cannot
// tell them apart; what the two values MEAN to the ordering is pinned in `sort.test.ts` instead.
// Comments go first, so documenting the rule cannot satisfy it (`config/responsive.test.ts`).
const source = readRepoSource('src/components/organisms/EventsList/DynamicEventsList.tsx')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1')
  .replace(/\s+/g, '')
  // Prettier adds a trailing comma once a call wraps, so the argument list may grow or shrink
  // without breaking the assertions below.
  .replace(/,\)/g, ')')

describe('DynamicEventsList', () => {
  it('sorts against the base language, never the resolved locale', () => {
    // A call this no longer finds is a failure, not an empty pass.
    expect(source.match(/sortEvents\(/g)).toHaveLength(1)
    expect(source).toContain('sortEvents(events,languageCode)')
  })

  // A row under the region filter reads as it does on that region's own page.
  it('scopes each row to the region the filter narrows to', () => {
    expect(source).toContain('indexRegions(regions).bySlug.get(filters.region)?.id')
    expect(source).toContain('listedUnder={listedUnder}')
  })

  // The empty-state note is the policy row's own sentence, with no boundary to name.
  it('lets the no-nearby row own its whole sentence', () => {
    expect(source).toContain("<EmptyResultsdistant={more==='farther'}/>")
    expect(source).toContain('<FallbackAlertkind="no-nearby"offer={{')
  })

  // A card prints the distance its class carries, so a map-centre one must not reach it.
  it('hands the cards a distance only from a searched point', () => {
    expect(source).toContain('keepSearchedDistances(sorted,searched)')
    expect(source).toContain('revealRows(listed,')
  })
})
