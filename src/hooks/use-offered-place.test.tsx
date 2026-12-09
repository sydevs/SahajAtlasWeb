import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { useOfferedPlace } from './use-offered-place'

import { DEFAULT_FILTERS, type EventFilters, type FilterFacets } from '@/lib/shape'

// What each region holds, so a count names the region it was taken over.
vi.mock('@/hooks/use-filter-counts', () => ({
  useFilterCounts: (filters: EventFilters | null) =>
    filters ? { counts: { total: filters.region === 'london' ? 7 : 99 } } : undefined,
}))
vi.mock('@/hooks/use-place-name', () => ({
  usePlaceName: (slug: string | null) => (slug === 'london' ? 'London' : undefined),
}))

// The form's own count, distinct from every count the mock above can give.
const facets = { counts: { total: 42 } } as FilterFacets

const render = (answered: string | null, counting?: { filters: EventFilters }) => {
  function Probe() {
    const place = useOfferedPlace(answered, counting && { ...counting, facets })

    return <>{place ? `${place.name} ${place.pressed} ${place.count}` : '∅'}</>
  }

  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/search?q=London']}>
      <Probe />
    </MemoryRouter>,
  )
}

const counted = (answered: string | null, filters: EventFilters) => render(answered, { filters })

describe('useOfferedPlace', () => {
  it("counts the answered place with the form's own count", () => {
    expect(counted('london', { ...DEFAULT_FILTERS, region: 'london' })).toBe('London true 42')
  })

  it('offers nothing before a place is answered', () => {
    expect(counted(null, DEFAULT_FILTERS)).toBe('∅')
  })

  it('offers the place to a surface that asked for no count', () => {
    expect(render('london')).toBe('London true undefined')
  })
})
