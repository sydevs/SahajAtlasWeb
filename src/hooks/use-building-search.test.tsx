// @vitest-environment jsdom
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useBuildingSearch } from './use-building-search'

/**
 * jsdom, because the subject is a hook's behaviour over time: a pick, a lookup in flight, and
 * what a second pick or an unmount does to the first one's answer.
 */

const lib = vi.hoisted(() => ({ suggest: vi.fn(), address: vi.fn() }))

vi.mock('@/lib/geocode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/geocode')>()),
  buildingSuggestions: lib.suggest,
  buildingStreetAddress: lib.address,
}))

// What `buildingSuggestions` answers — the shape the real helper builds, and `isBuildingFeature`
// here is the real one, so the mark is what the branch is actually read from.
const building = {
  syBuilding: true,
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0, 0] },
  properties: {
    name: 'Balham Library',
    place_formatted: 'London SW12 9BS, United Kingdom',
    full_address: '16 Ramsden Road, London SW12 9BS, United Kingdom',
  },
} as unknown as GeocodingFeature

// Placed, because what a pick must not do is move it: Mapbox allows storing nothing a Search Box
// request answered, so the stored point is this one until the visitor moves the pin (#634).
const ramsdenRoad = {
  geometry: { type: 'Point', coordinates: [-0.1521, 51.4448] },
  properties: {
    name: '16 Ramsden Road',
    coordinates: { longitude: -0.1521, latitude: 51.4448 },
  },
} as unknown as GeocodingFeature

// What the field hands `suggest`: the language and country its own address suggestions are
// scoped to. Nothing else can resolve it, so the hook has no option of its own for either.
const inLondon = { locale: 'en', country: 'GB' }

let host: HTMLElement
let picked: GeocodingFeature[]
let names: (string | undefined)[]
let api: ReturnType<typeof useBuildingSearch>

function Host({ proximity }: { proximity?: { lng: number; lat: number } }) {
  api = useBuildingSearch({
    proximity,
    onSelect: (feature, name) => {
      picked.push(feature)
      names.push(name)
    },
  })

  return <p>{api.noStreetAddress !== null ? `no-address:${api.noStreetAddress}` : ''}</p>
}

const mount = (proximity?: { lng: number; lat: number }) => {
  host = document.createElement('div')
  document.body.append(host)

  const root = createRoot(host)

  act(() => root.render(<Host proximity={proximity} />))

  return root
}

const note = () => host.querySelector('p')?.textContent ?? ''

beforeEach(() => {
  picked = []
  names = []
  lib.suggest.mockReset().mockResolvedValue([building])
  lib.address.mockReset().mockResolvedValue(ramsdenRoad)
})

afterEach(() => host.remove())

describe('suggesting buildings', () => {
  it('searches in one billable session, near the flow’s own point and in its country', async () => {
    mount({ lng: -0.15, lat: 51.44 })
    await act(async () => void (await api.suggest('libr', inLondon)))
    await act(async () => void (await api.suggest('library', inLondon)))

    const tokens = lib.suggest.mock.calls.map(([, options]) => options.sessionToken)

    expect(tokens[0]).toBeTruthy()
    expect(tokens[1]).toBe(tokens[0])
    expect(lib.suggest).toHaveBeenLastCalledWith(
      'library',
      expect.objectContaining({
        proximity: { lng: -0.15, lat: 51.44 },
        locale: 'en',
        country: 'GB',
      }),
    )
  })

  // A pick retrieves nothing (#634), so nothing closes the session: a second token here would be
  // a second billed session for one visitor changing their mind.
  it('keeps that session across a pick, which closes none', async () => {
    mount()
    await act(async () => void (await api.suggest('library', inLondon)))
    await act(async () => api.select(building))
    await act(async () => void (await api.suggest('hall', inLondon)))

    const [first, second] = lib.suggest.mock.calls.map(([, o]) => o.sessionToken)

    expect(lib.suggest.mock.calls).toHaveLength(2)
    expect(first).toBeTruthy()
    expect(second).toBe(first)
  })

  // ⚠ The geocoder AWAITS this before it renders anything, so a rejection here would take its
  // own street addresses off the list. Nothing it calls may throw out of this.
  it('never rejects, whatever the search does', async () => {
    lib.suggest.mockRejectedValue(new Error('429'))
    mount()

    await expect(
      act(async () => void (await api.suggest('library', inLondon))),
    ).resolves.not.toThrow()
  })
})

describe('picking', () => {
  // The pick's lookup is scoped like the search that offered the row: a street address worded
  // in another language, or found in another country, is not the venue the visitor chose.
  it('passes on the storable street address, never the building', async () => {
    mount()
    await act(async () => void (await api.suggest('library', inLondon)))
    await act(async () => api.select(building))

    expect(lib.address).toHaveBeenCalledWith(building, expect.objectContaining(inLondon))
    // Whole and unmoved: its point is the one the flow submits.
    expect(picked).toEqual([ramsdenRoad])
    // The name the visitor picked it by travels beside it, for the building's own name field.
    expect(names).toEqual(['Balham Library'])
  })

  it('picks nothing and says so where the building has no street address', async () => {
    lib.address.mockResolvedValue(null)
    mount()
    await act(async () => api.select(building))

    expect(picked).toEqual([])
    expect(note()).toBe('no-address:Balham Library')

    act(() => api.clearNote())
    expect(note()).toBe('')
  })

  it('passes an ordinary geocoding answer straight through, with no second lookup', async () => {
    mount()
    await act(async () => api.select(ramsdenRoad))

    expect(picked).toEqual([ramsdenRoad])
    expect(names).toEqual([undefined])
    expect(lib.address).not.toHaveBeenCalled()
  })

  // A slower first lookup must not overwrite what the visitor picked after it.
  it('keeps the later pick when two lookups overlap', async () => {
    const hall = { ...building, properties: { ...building.properties, name: 'City Hall' } }
    const cityHall = { properties: { name: '453 W 12th Ave' } } as unknown as GeocodingFeature
    let slow: (feature: GeocodingFeature) => void = () => {}

    lib.address.mockReturnValueOnce(new Promise<GeocodingFeature>((r) => (slow = r)))
    lib.address.mockResolvedValueOnce(cityHall)
    mount()
    await act(async () => api.select(building))
    await act(async () => api.select(hall as GeocodingFeature))
    await act(async () => slow(ramsdenRoad))

    expect(picked).toEqual([cityHall])
  })

  // An ordinary address picked while a building's lookup is still out: the building's late
  // answer would otherwise replace the address the visitor actually chose.
  it('is not overwritten by a building lookup the visitor moved on from', async () => {
    let slow: (feature: GeocodingFeature) => void = () => {}

    lib.address.mockReturnValueOnce(new Promise<GeocodingFeature>((r) => (slow = r)))
    mount()
    await act(async () => api.select(building))
    await act(async () => api.select(ramsdenRoad))
    await act(async () => slow({ properties: { name: 'stale' } } as unknown as GeocodingFeature))

    expect(picked).toEqual([ramsdenRoad])
  })

  it('abandons a lookup the field outlived', async () => {
    let slow: (feature: GeocodingFeature) => void = () => {}

    lib.address.mockReturnValueOnce(new Promise<GeocodingFeature>((r) => (slow = r)))

    const root = mount()

    await act(async () => api.select(building))
    act(() => root.unmount())
    await act(async () => slow(ramsdenRoad))

    expect(picked).toEqual([])
  })
})
