import type { GeocodingOptions } from '@mapbox/search-js-core'
import type { ReactNode } from 'react'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

import { SearchField } from '@/views/shared'

// Node-only SSR assertions (see `docs/testing.md`). The geocoder is a custom element that cannot
// mount here, so it is stood in for by a stub recording the options it was handed — the request
// Mapbox will receive.
const geocoder = vi.hoisted(() => ({
  mounts: [] as Partial<GeocodingOptions>[],
  locale: 'en' as 'en' | 'fr',
}))

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: ({ options }: { options: Partial<GeocodingOptions> }) => {
    geocoder.mounts.push(options)

    return null
  },
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/config/i18n', () => ({ default: { language: 'en' } }))
vi.mock('@/hooks/use-locale', async () =>
  (await import('@/test-support/mock-locale')).mockLocale(() => ({ locale: geocoder.locale })),
)
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: undefined }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  // The region tree the route's country is looked up in. `uk` is a country whose slug is not its
  // code, so only its `isoCode` can scope the search.
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data:
      queryKey[0] === 'regions'
        ? [
            { id: 1, slug: 'gb', level: 'country', isoCode: 'GB' },
            { id: 2, slug: 'uk', level: 'country', isoCode: 'GB' },
            { id: 3, slug: 'it', level: 'country', isoCode: 'IT' },
          ]
        : undefined,
  }),
  useQueryClient: () => ({ getQueryData: () => undefined }),
}))
vi.mock('@/config/api', () => ({
  default: {},
  clientQuery: () => ({ queryKey: ['client'] }),
  eventQuery: () => ({ queryKey: ['event'] }),
  geojsonQuery: () => ({ queryKey: ['geojson'] }),
  regionQuery: () => ({ queryKey: ['region'] }),
  regionsQuery: () => ({ queryKey: ['regions'] }),
}))

const optionsOf = (element: ReactNode, route = '/') => {
  geocoder.mounts.length = 0
  renderToStaticMarkup(<MemoryRouter initialEntries={[route]}>{element}</MemoryRouter>)

  // A field that never reached the stub would make every absence assertion below vacuous.
  if (geocoder.mounts.length !== 1) throw new Error(`${geocoder.mounts.length} geocoders mounted`)

  return geocoder.mounts[0]
}

// A spread key escapes the excess-property check, so every option spread into `<Geocoder options>`
// needs a case here.
describe('MapSearch — the options a mount hands the geocoder', () => {
  it('asks for a permanent answer where the caller says the answer is submitted', () => {
    expect(
      optionsOf(<MapSearch permanent value="" onChange={() => {}} onSelect={() => {}} />).permanent,
    ).toBe(true)
  })

  // Absent, not `false` — the geocoder serializes what it is given.
  it('sends no permanent option by default', () => {
    expect(
      optionsOf(<MapSearch value="" onChange={() => {}} onSelect={() => {}} />),
    ).not.toHaveProperty('permanent')
  })

  it('leaves the header search field temporary', () => {
    expect(optionsOf(<SearchField />)).not.toHaveProperty('permanent')
  })

  it('scopes the lookup to the country the route names, and to none without one', () => {
    expect(
      optionsOf(<MapSearch value="" onChange={() => {}} onSelect={() => {}} />, '/gb').country,
    ).toBe('GB')
    expect(
      optionsOf(<MapSearch value="" onChange={() => {}} onSelect={() => {}} />),
    ).not.toHaveProperty('country')
  })

  it("reads the route's country off its code, never its slug", () => {
    expect(
      optionsOf(<MapSearch value="" onChange={() => {}} onSelect={() => {}} />, '/uk').country,
    ).toBe('GB')
  })

  it('narrows to a place page’s box inside its country, and sends no box elsewhere', () => {
    const genova = {
      name: 'Genova',
      bounds: [8.7, 44.38, 9.1, 44.52] as [number, number, number, number],
    }

    expect(optionsOf(<SearchField within={genova} />, '/it/liguria/genova')).toMatchObject({
      bbox: genova.bounds,
      country: 'IT',
    })
    expect(optionsOf(<SearchField />, '/it')).not.toHaveProperty('bbox')
  })

  // The locale is read per render, so a switch reaches the options the element is handed and the
  // geocoder needs no relabelling call of its own — unlike the map, which reads `language` once.
  it('hands the geocoder the current locale, and the next one after a switch', () => {
    geocoder.locale = 'en'
    expect(optionsOf(<MapSearch value="" onChange={() => {}} onSelect={() => {}} />).language).toBe(
      'en',
    )
    geocoder.locale = 'fr'
    expect(optionsOf(<MapSearch value="" onChange={() => {}} onSelect={() => {}} />).language).toBe(
      'fr',
    )
    geocoder.locale = 'en'
  })
})
