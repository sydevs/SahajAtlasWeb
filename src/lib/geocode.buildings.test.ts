import type { GeocodingFeature } from '@mapbox/search-js-core'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildingStreetAddress, buildingSuggestions, isBuildingFeature } from './geocode'

// The two Mapbox APIs the venue field reaches, stood in for by stubs recording what each was
// asked — the request is the contract, and Mapbox's storage terms are a property of it.
const api = vi.hoisted(() => ({
  suggest: vi.fn(),
  forward: vi.fn(),
}))

vi.mock('@mapbox/search-js-core', () => ({
  SearchBoxCore: class {
    suggest = api.suggest
  },
  GeocodingCore: class {
    forward = api.forward
  },
}))

// A Search Box POI suggestion, reduced to the four fields read. The real one carries a
// `mapbox_id`, a `context` and a dozen more, and the point of several assertions below is that
// none of them survive into what the flow keeps.
const library = {
  name: 'Vancouver Central Library',
  place_formatted: 'Vancouver, British Columbia, Canada',
  full_address: '350 W Georgia St, Vancouver, British Columbia V6B 6B1, Canada',
  mapbox_id: 'dXJuOm1ieHBvaTpsaWJyYXJ5',
  context: { place: { name: 'Vancouver' } },
}

const georgiaSt = { properties: { name: '350 W Georgia St' } } as unknown as GeocodingFeature

beforeEach(() => {
  vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', 'pk.test')
  api.suggest.mockReset().mockResolvedValue({ suggestions: [library] })
  api.forward.mockReset().mockResolvedValue({ features: [georgiaSt] })
})

afterEach(() => vi.unstubAllEnvs())

describe('buildingSuggestions', () => {
  it('asks Search Box for buildings, in one billable session, near the flow’s own point', async () => {
    await buildingSuggestions('library', {
      sessionToken: 'session-1',
      proximity: { lng: -123, lat: 49 },
      locale: 'fr',
      country: 'CA',
    })

    expect(api.suggest).toHaveBeenCalledWith(
      'library',
      expect.objectContaining({
        sessionToken: 'session-1',
        types: 'poi',
        language: 'fr',
        country: 'CA',
        proximity: { lng: -123, lat: 49 },
      }),
    )
  })

  // The geocoder's own listbox draws a suggestion from these two, so a feature missing them
  // renders as a blank row.
  it('shapes a building the way the geocoder’s list draws one', async () => {
    const [feature] = await buildingSuggestions('library', { sessionToken: 's' })

    expect(feature.properties.name).toBe('Vancouver Central Library')
    expect(feature.properties.place_formatted).toBe('Vancouver, British Columbia, Canada')
    expect(isBuildingFeature(feature)).toBe(true)
  })

  // Mapbox's terms allow storing nothing from a Search Box answer, so the only field carried is
  // the address text the storable lookup is run on.
  it('carries no Search Box id or context out of the suggestion', async () => {
    const [feature] = await buildingSuggestions('library', { sessionToken: 's' })

    expect(JSON.stringify(feature)).not.toContain(library.mapbox_id)
    expect(feature.properties).not.toHaveProperty('context')
    expect(feature.properties.mapbox_id).toBeUndefined()
  })

  // Without one there is nothing to look an address up on, so the row could only ever fail.
  it('drops a suggestion with no address text', async () => {
    api.suggest.mockResolvedValue({ suggestions: [{ ...library, full_address: '' }] })

    expect(await buildingSuggestions('library', { sessionToken: 's' })).toEqual([])
  })

  it('offers nothing rather than failing, so the address suggestions beside it still answer', async () => {
    api.suggest.mockRejectedValue(new Error('429'))
    expect(await buildingSuggestions('library', { sessionToken: 's' })).toEqual([])

    api.suggest.mockResolvedValue({ suggestions: [library] })
    vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', '')
    expect(await buildingSuggestions('library', { sessionToken: 's' })).toEqual([])
  })

  it('asks nothing for blank text', async () => {
    expect(await buildingSuggestions('   ', { sessionToken: 's' })).toEqual([])
    expect(api.suggest).not.toHaveBeenCalled()
  })

  // ⚠ The geocoder awaits this before it renders any suggestion, its own street addresses
  // included, and it has already hidden its spinner — so a request that never settles withholds
  // the field's real answer in silence. An error was always handled; a stall was not.
  it('gives up rather than holding the street addresses back', async () => {
    vi.useFakeTimers()
    api.suggest.mockReturnValue(new Promise(() => {}))

    const answered = buildingSuggestions('library', { sessionToken: 's' })

    await vi.advanceTimersByTimeAsync(5000)
    expect(await answered).toEqual([])
    vi.useRealTimers()
  })
})

describe('buildingStreetAddress', () => {
  const building = async () => (await buildingSuggestions('library', { sessionToken: 's' }))[0]

  // SahajCloud stores what this answers, and Mapbox allows that only from a permanent lookup.
  it('runs a storable lookup, for a street address alone, on the building’s own address text', async () => {
    expect(await buildingStreetAddress(await building(), { locale: 'en' })).toBe(georgiaSt)
    expect(api.forward).toHaveBeenCalledWith(
      library.full_address,
      expect.objectContaining({ permanent: true, language: 'en' }),
    )
    expect([...api.forward.mock.calls[0][1].types]).toEqual(['address'])
  })

  it('is one lookup, so a pick is billed once', async () => {
    await buildingStreetAddress(await building(), {})

    expect(api.forward).toHaveBeenCalledTimes(1)
  })

  it('answers nothing where Geocoding knows no street address for the building', async () => {
    api.forward.mockResolvedValue({ features: [] })
    expect(await buildingStreetAddress(await building(), {})).toBeNull()

    api.forward.mockRejectedValue(new Error('500'))
    expect(await buildingStreetAddress(await building(), {})).toBeNull()
  })
})

describe('isBuildingFeature', () => {
  // The pick path branches on this, so a real geocoding answer reading as a building would send
  // the flow looking its own address up again.
  it('refuses an ordinary geocoding answer', () => {
    expect(isBuildingFeature(georgiaSt)).toBe(false)
    expect(isBuildingFeature({} as GeocodingFeature)).toBe(false)
  })
})
