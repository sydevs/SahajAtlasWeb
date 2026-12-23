import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { useFilterScope } from './use-filter-counts'

import { DEFAULT_FILTERS, type EventFilters } from '@/lib/shape'

// The scope's own place, recorded at the boundary: it is what the counts are taken over, and the
// URL never names it on a place page (`listScope`).
const scoped = vi.hoisted(() => ({ slug: undefined as string | null | undefined }))

vi.mock('@/hooks/use-region-matcher', () => ({
  useRegionMatcher: (slug: string | null) => {
    scoped.slug = slug

    return undefined
  },
}))
vi.mock('@/hooks/use-feed', () => ({ useFeed: () => ({ data: { features: [] } }) }))
vi.mock('@/hooks/use-search-country', () => ({ useSearchCountry: () => undefined }))

const scopeAt = (path: string, filters: EventFilters | null = DEFAULT_FILTERS) => {
  scoped.slug = undefined

  const Probe = () => {
    useFilterScope(filters)

    return null
  }

  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
    </MemoryRouter>,
  )

  return scoped.slug
}

describe('useFilterScope', () => {
  it("counts a place page's own place, answered or not", () => {
    expect(scopeAt('/gb')).toBe('gb')
    expect(scopeAt('/gb/filters')).toBe('gb')
    expect(scopeAt('/gb/london', { ...DEFAULT_FILTERS, timeOfDay: ['evening'] })).toBe('london')
  })

  it("counts the calendar's own place, which its query names", () => {
    const named = { ...DEFAULT_FILTERS, region: 'gb' }

    expect(scopeAt('/calendar', named)).toBe('gb')
    expect(scopeAt('/calendar/filters', named)).toBe('gb')
  })

  it('counts the whole feed off a place page, whatever the query says', () => {
    expect(scopeAt('/?region=gb')).toBeNull()
    expect(scopeAt('/search?region=gb')).toBeNull()
  })

  it('takes nothing for a caller that is not counting', () => {
    expect(scopeAt('/gb', null)).toBeNull()
  })
})
