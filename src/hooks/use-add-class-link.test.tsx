import type { RegionNode } from '@/types'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useAddClassButton, useAddClassLink } from './use-add-class-link'

import { regionsQuery } from '@/config/api'

// Node-only SSR: both hooks read the cache and the route, and answer at render.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { place?: string }) =>
      options?.place ? `${key}:${options.place}` : key,
  }),
}))
vi.mock('@/config/i18n', () => ({ default: { language: 'en' } }))
vi.mock('@/hooks/use-locale', async () =>
  (await import('@/test-support/mock-locale')).mockLocale({
    countryName: (code) => new Intl.DisplayNames('en', { type: 'region' }).of(code),
  }),
)

const layout = vi.hoisted(() => ({ wide: true, hasMap: true }))

vi.mock('@/config/responsive', () => ({ useIsWideWidget: () => layout.wide }))
vi.mock('@/hooks/use-map-controller', () => ({ useMapController: () => layout }))

afterEach(() => {
  layout.wide = true
  layout.hasMap = true
})

const REGIONS: RegionNode[] = [
  { id: 1, slug: 'gb', name: 'United Kingdom', level: 'country', parent: null },
  { id: 2, slug: 'london', name: 'London', level: 'city', parent: 1 },
  { id: 3, slug: 'balham-library', name: 'Balham Library', level: 'venue', parent: 2 },
]

const render = (read: () => unknown, route = '/') => {
  const client = new QueryClient()
  let answer: unknown

  client.setQueryData(regionsQuery('en').queryKey, REGIONS)

  function Probe() {
    answer = read()

    return null
  }

  renderToStaticMarkup(
    <MemoryRouter initialEntries={[route]}>
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  return answer
}

describe('useAddClassLink', () => {
  it('names no place where there is none, and opens the flow at the root', () => {
    expect(render(() => useAddClassLink())).toEqual({
      href: '/add',
      label: 'countries.add_class',
      description: 'countries.add_class_hint',
    })
  })

  it("takes the route's deepest place where the caller names none", () => {
    expect(render(() => useAddClassLink(), '/gb/london/507')).toMatchObject({
      href: '/gb/london/add',
      label: 'countries.add_class_in:London',
    })
  })

  it('names the place, and opens the flow over it', () => {
    expect(render(() => useAddClassLink({ slug: 'london', path: '/gb/london' }))).toMatchObject({
      href: '/gb/london/add',
      label: 'countries.add_class_in:London',
    })
  })

  it('names a venue by the town it stands in', () => {
    expect(
      render(() => useAddClassLink({ slug: 'balham-library', path: '/gb/london/balham-library' })),
    ).toMatchObject({
      href: '/gb/london/balham-library/add',
      label: 'countries.add_class_in:London',
    })
  })

  it('names a country in the reader’s own language', () => {
    expect(render(() => useAddClassLink({ slug: 'gb', path: '/gb' }))).toMatchObject({
      label: 'countries.add_class_in:United Kingdom',
    })
  })
})

describe('useAddClassButton', () => {
  it('opens the flow for the deepest place on screen, named in the button’s name', () => {
    expect(render(() => useAddClassButton(), '/gb/london/507')).toEqual({
      href: '/gb/london/add',
      label: 'submit.chrome.title_add',
      name: 'countries.add_class_in:London',
    })
    expect(render(() => useAddClassButton(), '/search')).toMatchObject({ href: '/add' })
  })

  it('hides on a narrow widget and without a map', () => {
    layout.wide = false
    expect(render(() => useAddClassButton(), '/gb')).toBeNull()

    layout.wide = true
    layout.hasMap = false
    expect(render(() => useAddClassButton(), '/gb')).toBeNull()
  })

  it('hides while the flow is open, and under the filters’ drawer and the full-width calendar', () => {
    expect(render(() => useAddClassButton(), '/gb/london/add')).toBeNull()
    expect(render(() => useAddClassButton(), '/gb/oxford/507/correct')).toBeNull()
    expect(render(() => useAddClassButton(), '/calendar/filters')).toBeNull()
    expect(render(() => useAddClassButton(), '/calendar')).toBeNull()
    expect(render(() => useAddClassButton(), '/calendar/week')).not.toBeNull()
  })
})
