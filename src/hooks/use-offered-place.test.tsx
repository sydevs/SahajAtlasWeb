import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { type OfferedPlace, usePlaceCount } from './use-offered-place'

import { DEFAULT_FILTERS, type EventFilters } from '@/lib/shape'

// What each region holds, so a count names the region it was taken over.
vi.mock('@/hooks/use-filter-counts', () => ({
  useFilterCounts: (filters: EventFilters) => ({
    counts: { total: filters.region === 'london' ? 7 : 99 },
  }),
}))
vi.mock('@/hooks/use-place-name', () => ({ usePlaceName: () => undefined }))

const count = (filters: EventFilters, place: OfferedPlace | null) => {
  function Probe() {
    return <>{usePlaceCount(filters, place) ?? '∅'}</>
  }

  return renderToStaticMarkup(<Probe />)
}

const london = { slug: 'london', name: 'London' }

describe('usePlaceCount', () => {
  it('counts the place the results are narrowed to', () => {
    expect(count({ ...DEFAULT_FILTERS, region: 'london' }, { ...london, pressed: true })).toBe('7')
  })

  // Let go, the results are wider, so the place is counted as if pressed again.
  it('counts a place let go as if it were pressed', () => {
    expect(count(DEFAULT_FILTERS, { ...london, pressed: false })).toBe('7')
  })
})
