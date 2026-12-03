// @vitest-environment jsdom
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

/**
 * jsdom, because the subject is the geocoder ELEMENT: the venue field offers its buildings
 * through `componentOptions.customSearch`, which no prop of the React wrapper carries, so the
 * wiring only exists once there is an element to set it on. The stub below renders the same tag
 * the real wrapper does and hands the test its callbacks.
 */

const geocoder = vi.hoisted(() => ({
  retrieve: (_feature: unknown) => {},
  change: (_text: string) => {},
}))

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: (props: { onRetrieve: (f: unknown) => void; onChange: (v: string) => void }) => {
    geocoder.retrieve = props.onRetrieve
    geocoder.change = props.onChange

    return createElement('mapbox-geocoder')
  },
}))

const lib = vi.hoisted(() => ({ suggest: vi.fn(), address: vi.fn() }))

vi.mock('@/lib/geocode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/geocode')>()),
  buildingSuggestions: lib.suggest,
  buildingStreetAddress: lib.address,
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-US' }),
}))
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: undefined }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/config/api', () => ({ default: {}, clientQuery: () => ({ queryKey: ['client'] }) }))

// What `buildingSuggestions` answers, built by the real helper in `geocode.buildings.test.ts`.
const library = {
  syBuilding: true,
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0, 0] },
  properties: {
    name: 'Vancouver Central Library',
    place_formatted: 'Vancouver, British Columbia, Canada',
    full_address: '350 W Georgia St, Vancouver, British Columbia V6B 6B1, Canada',
  },
} as unknown as GeocodingFeature

const georgiaSt = {
  properties: {
    mapbox_id: 'dXJuOm1ieGFkcjo4OA',
    feature_type: 'address',
    name: '350 W Georgia St',
  },
} as unknown as GeocodingFeature

type GeocoderElement = Element & {
  componentOptions?: {
    customSearch?: (text: string) => Promise<GeocodingFeature[]>
    flyTo?: boolean
  }
}

let host: HTMLElement
let picked: GeocodingFeature[]

const element = () => host.querySelector<GeocoderElement>('mapbox-geocoder')
const customSearch = () => element()?.componentOptions?.customSearch
const status = () => host.querySelector('[role="status"]')?.textContent ?? ''

function Host({ buildings }: { buildings?: boolean }) {
  const [text, setText] = useState('')

  return (
    <MapSearch
      inline
      permanent
      buildings={buildings}
      proximity={{ lng: -123, lat: 49 }}
      types="address"
      value={text}
      onChange={setText}
      onSelect={(feature) => picked.push(feature)}
    />
  )
}

const mount = (buildings = true) => {
  host = document.createElement('div')
  document.body.append(host)
  act(() =>
    createRoot(host).render(
      <MemoryRouter>
        <Host buildings={buildings} />
      </MemoryRouter>,
    ),
  )
}

beforeEach(() => {
  picked = []
  lib.suggest.mockReset().mockResolvedValue([library])
  lib.address.mockReset().mockResolvedValue(georgiaSt)
})

afterEach(() => host.remove())

describe('the venue field’s building suggestions', () => {
  it('offers them through the geocoder’s own list, so they keep its keyboard and Escape', () => {
    mount()

    expect(customSearch()).toBeTypeOf('function')
  })

  // The online city field and the header's place search ask for places, and a building would be
  // neither storable nor the thing those fields answer.
  it('offers none where the caller did not ask for them', () => {
    mount(false)

    expect(customSearch()).toBeUndefined()
  })

  it('bills one session from the first keystroke to the pick, and opens a new one after it', async () => {
    mount()
    await act(async () => void (await customSearch()?.('libr')))
    await act(async () => void (await customSearch()?.('library')))

    const first = lib.suggest.mock.calls.map(([, options]) => options.sessionToken)

    expect(first[0]).toBeTruthy()
    expect(first[1]).toBe(first[0])

    await act(async () => void geocoder.retrieve(library))
    await act(async () => void (await customSearch()?.('hall')))

    expect(lib.suggest.mock.calls[2][1].sessionToken).not.toBe(first[0])
  })

  it('searches near the point the flow opened from', async () => {
    mount()
    await act(async () => void (await customSearch()?.('library')))

    expect(lib.suggest).toHaveBeenCalledWith(
      'library',
      expect.objectContaining({ proximity: { lng: -123, lat: 49 }, locale: 'en' }),
    )
  })
})

describe('picking a building', () => {
  // The whole point: Search Box found it, and the storable Geocoding answer is what is kept.
  it('submits the storable street address, never the building', async () => {
    mount()
    await act(async () => void geocoder.retrieve(library))

    expect(lib.address).toHaveBeenCalledWith(library, expect.objectContaining({ locale: 'en' }))
    expect(picked).toEqual([georgiaSt])
  })

  it('picks nothing and says so where the building has no street address', async () => {
    lib.address.mockResolvedValue(null)
    mount()
    await act(async () => void geocoder.retrieve(library))

    expect(picked).toEqual([])
    expect(status()).toBe('common.errors.no_street_address')
    // The panel's Escape closes this answer before it closes the panel.
    expect(host.querySelector('[data-sy-search-open]')).not.toBeNull()
  })

  it('clears that answer once the visitor types again', async () => {
    lib.address.mockResolvedValue(null)
    mount()
    await act(async () => void geocoder.retrieve(library))
    act(() => geocoder.change('Georgia'))

    expect(status()).toBe('')
  })

  // A second pick while the first is still in flight: the slower reply must not overwrite it.
  it('keeps the latest pick when two lookups overlap', async () => {
    const hall = { ...library, properties: { ...library.properties, name: 'City Hall' } }
    const cityHall = { properties: { name: '453 W 12th Ave' } } as unknown as GeocodingFeature
    let slow: (f: GeocodingFeature) => void = () => {}

    lib.address.mockReturnValueOnce(new Promise<GeocodingFeature>((r) => (slow = r)))
    lib.address.mockResolvedValueOnce(cityHall)
    mount()
    await act(async () => void geocoder.retrieve(library))
    await act(async () => void geocoder.retrieve(hall as GeocodingFeature))
    await act(async () => slow(georgiaSt))

    expect(picked).toEqual([cityHall])
  })

  // An ordinary address suggestion is the geocoder's own answer, already storable.
  it('passes a geocoding answer straight through, with no second lookup', async () => {
    mount()
    await act(async () => void geocoder.retrieve(georgiaSt))

    expect(picked).toEqual([georgiaSt])
    expect(lib.address).not.toHaveBeenCalled()
  })

  // A building suggestion has no coordinates, so the element's own `flyTo` would carry a bound
  // map to null island. It reads the option synchronously after this event, before the restore.
  it('keeps the geocoder from flying a bound map to a building, and restores it after', async () => {
    mount()
    act(() => geocoder.retrieve(library))

    expect(element()?.componentOptions?.flyTo).toBe(false)
    await act(async () => {})
    expect(element()?.componentOptions?.flyTo).toBeUndefined()
  })
})
