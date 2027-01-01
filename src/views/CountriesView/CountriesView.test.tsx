import type { ReactNode } from 'react'
import type { Geojson, RegionListItem, RegionNode } from '@/types'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { CountriesView } from './CountriesView'

import { clientQuery, countriesQuery, geojsonQuery, regionsQuery } from '@/config/api'
import atlasAuth from '@/config/api/auth'
import { DEFAULT_WIDGET_MODE, WidgetModeContext } from '@/config/mode'
import { mockGeojson, mockRegionNodes } from '@/mocks/regions'
import { renderWithI18n, testI18n } from '@/test-support/render-with-i18n'
import { turkishBrowser } from '@/test-support/turkish-browser'

vi.mock('@/config/i18n', () => ({ default: { language: 'en' } }))
vi.mock('@/hooks/use-add-class-link', () => ({ useAddClassLink: () => ({ label: 'add' }) }))
vi.mock('@/components/atoms/Drawer', () => ({
  DrawerBody: ({ children }: { children: ReactNode }) => <section>{children}</section>,
  DrawerHeader: () => null,
  DrawerToolbar: () => null,
}))
vi.mock('@/components/molecules', () => ({
  List: ({ children }: { children: ReactNode }) => <ul>{children}</ul>,
  ListItem: ({ label, count, flag }: { label: string; count?: number; flag?: string }) => (
    <li data-flag={flag}>
      {label}:{count}
    </li>
  ),
}))
vi.mock('@/views/ListClamp', () => ({
  ListClamp: ({ children }: { children: ReactNode }) => <ul>{children}</ul>,
}))
vi.mock('@/views/MatchingClasses', () => ({ MatchingClasses: () => null }))
vi.mock('@/views/shared', () => ({
  LocationLine: () => null,
  SearchField: () => null,
  useDrawerControl: () => ({ collapsed: false }),
  useFrameOnTop: () => {},
  useRootHeader: () => false,
}))

const home = mockRegionNodes[0]
const treeIn = (locale: string): RegionNode[] =>
  mockRegionNodes.map((node) =>
    node.id === home.id ? { ...node, webUrl: `https://atlas.example/${locale}` } : node,
  )

const italy: RegionListItem = {
  id: 9,
  slug: 'it',
  level: 'country',
  name: 'Italy',
  countryCode: 'IT',
  eventCount: 1,
  path: '/it',
}

const render = (feed: Geojson = mockGeojson, countries: RegionListItem[] = []) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })

  client.setQueryData<RegionListItem[]>(countriesQuery('en').queryKey, countries)
  client.setQueryData(geojsonQuery('en').queryKey, feed)
  client.setQueryData(regionsQuery('de').queryKey, treeIn('de'))
  client.setQueryData(regionsQuery('en').queryKey, treeIn('en'))
  client.setQueryData(clientQuery(atlasAuth.apiKey).queryKey, {
    id: 1,
    region: { id: home.id, slug: home.slug, level: home.level },
  })

  return renderWithI18n(
    <QueryClientProvider client={client}>
      <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, standalone: true }}>
        <MemoryRouter>
          <CountriesView />
        </MemoryRouter>
      </WidgetModeContext.Provider>
    </QueryClientProvider>,
  )
}

describe('CountriesView', () => {
  it('badges the online classes the feed holds, and shows no entry without one', () => {
    const located = mockGeojson.features.filter(
      ({ properties }) => properties.eventType !== 'online',
    )
    const label = testI18n.t('countries.online_title')
    const online = mockGeojson.features.length - located.length

    expect(online).toBeGreaterThan(0)
    expect(render()).toContain(`${label}:${online}<`)
    expect(render({ ...mockGeojson, features: located })).not.toContain(label)
  })

  it('draws the flag of Italy in a Turkish browser', () => {
    turkishBrowser()

    expect(render(mockGeojson, [italy])).toContain('data-flag="it"')

    vi.restoreAllMocks()
  })

  it("names the home region's page in the language on screen", () => {
    expect(render()).toContain('<link href="https://atlas.example/en" rel="canonical"/>')
  })
})
