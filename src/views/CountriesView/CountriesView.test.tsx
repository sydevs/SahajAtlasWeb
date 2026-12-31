import type { ReactNode } from 'react'
import type { Geojson, RegionListItem, RegionNode } from '@/types'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { CountriesView } from './CountriesView'

import { clientQuery, countriesQuery, geojsonQuery, regionsQuery } from '@/config/api'
import atlasAuth from '@/config/api/auth'
import { mockGeojson, mockRegionNodes } from '@/mocks/regions'

// `useLocale` answers English under SSR, whatever i18next holds.
vi.mock('react-i18next', () => {
  const i18n = { resolvedLanguage: 'en', on: () => {}, off: () => {}, store: { on: () => {} } }

  return { useTranslation: () => ({ t: (key: string) => key, i18n }) }
})
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))
vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: ReactNode }) => <head>{children}</head>,
}))
vi.mock('@/config/mode', () => ({ useWidgetMode: () => ({ standalone: true }) }))
vi.mock('@/hooks/use-add-class-link', () => ({ useAddClassLink: () => ({ label: 'add' }) }))
vi.mock('@/hooks/use-map-controller', () => ({ useMapController: () => ({ reset: () => {} }) }))
vi.mock('@/components/atoms/Drawer', () => ({
  DrawerBody: ({ children }: { children: ReactNode }) => <section>{children}</section>,
  DrawerHeader: () => null,
  DrawerToolbar: () => null,
}))
vi.mock('@/components/molecules', () => ({
  List: ({ children }: { children: ReactNode }) => <ul>{children}</ul>,
  ListItem: ({ label, count }: { label: string; count?: number }) => (
    <li>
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

const render = (feed: Geojson = mockGeojson) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })

  client.setQueryData<RegionListItem[]>(countriesQuery('en').queryKey, [])
  client.setQueryData(geojsonQuery('en').queryKey, feed)
  client.setQueryData(regionsQuery('de').queryKey, treeIn('de'))
  client.setQueryData(regionsQuery('en').queryKey, treeIn('en'))
  client.setQueryData(clientQuery(atlasAuth.apiKey).queryKey, {
    id: 1,
    region: { id: home.id, slug: home.slug, level: home.level },
  })

  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CountriesView />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CountriesView', () => {
  it('badges the online classes the feed holds, and shows no entry without one', () => {
    const located = mockGeojson.features.filter(
      ({ properties }) => properties.eventType !== 'online',
    )
    const online = mockGeojson.features.length - located.length

    expect(online).toBeGreaterThan(0)
    expect(render()).toContain(`countries.online_title:${online}<`)
    expect(render({ ...mockGeojson, features: located })).not.toContain('countries.online_title')
  })

  it("names the home region's page in the language on screen", () => {
    expect(render()).toContain('<link href="https://atlas.example/en" rel="canonical"/>')
  })
})
