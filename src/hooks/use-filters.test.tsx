// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { useEventFilters, useSetFilters } from './use-filters'

import { DEFAULT_FILTERS } from '@/lib/shape'

// jsdom, not SSR: every case here is a WRITE and the address it leaves, which only a re-render
// under a live router shows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot> | undefined

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
})

// A probe reads both hooks, and the address they leave, under a real router.
const filtersAt = (path: string) => {
  const seen: {
    filters?: ReturnType<typeof useEventFilters>
    set?: ReturnType<typeof useSetFilters>
    at?: string
  } = {}
  const Probe = () => {
    const location = useLocation()

    seen.filters = useEventFilters()
    seen.set = useSetFilters()
    seen.at = `${location.pathname}${location.search}`

    return null
  }

  root = createRoot(document.createElement('div'))
  act(() =>
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <Probe />
      </MemoryRouter>,
    ),
  )

  return seen as Required<typeof seen>
}

describe('useEventFilters', () => {
  it("reads a place only where the page names one: its path, or the calendar's query", () => {
    expect(filtersAt('/?region=gb&time=evening').filters.region).toBeNull()
    expect(filtersAt('/gb/london?region=fr&time=evening').filters.region).toBe('london')
    expect(filtersAt('/calendar?region=gb').filters.region).toBe('gb')
    expect(filtersAt('/calendar/filters?region=gb').filters.region).toBe('gb')
  })
})

describe('useSetFilters', () => {
  it('narrows the page it is on, never repeating its place in the URL', () => {
    const seen = filtersAt('/gb/london')

    act(() => seen.set.setFilters({ ...seen.filters, timeOfDay: ['evening'] }))
    expect(seen.at).toBe('/gb/london?time=evening')

    const world = filtersAt('/')

    act(() => world.set.setFilters({ ...DEFAULT_FILTERS, daysOfWeek: [2] }))
    expect(world.at).toBe('/?days=2')
  })

  it('clears the answers and keeps the place', () => {
    const seen = filtersAt('/gb/london?time=evening')

    expect(seen.filters.region).toBe('london')
    act(() => seen.set.clearFilters())
    expect(seen.at).toBe('/gb/london')

    const calendar = filtersAt('/calendar?region=gb&time=evening')

    act(() => calendar.set.clearFilters())
    expect(calendar.at).toBe('/calendar?region=gb')
  })
})
