import type { GeocodingFeature } from '@mapbox/search-js-core'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  atPoint,
  buildingPoint,
  buildingStreetAddress,
  buildingSuggestions,
  isBuildingFeature,
  sameStreet,
} from './geocode'

// The two Mapbox APIs the venue field reaches, stood in for by stubs recording what each was
// asked — the request is the contract, and Mapbox's storage terms are a property of it.
const api = vi.hoisted(() => ({
  suggest: vi.fn(),
  retrieve: vi.fn(),
  forward: vi.fn(),
}))

vi.mock('@mapbox/search-js-core', () => ({
  SearchBoxCore: class {
    suggest = api.suggest
    retrieve = api.retrieve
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

  // The id rides outside `properties`, only for `buildingPoint`, so nothing reading a feature's
  // properties — `featureToPlace` included — can take it for a stored id.
  it('carries no Search Box id or context in the suggestion’s properties', async () => {
    const [feature] = await buildingSuggestions('library', { sessionToken: 's' })

    expect(JSON.stringify(feature.properties)).not.toContain(library.mapbox_id)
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

  it('is one lookup where a numbered address answers, so a pick is billed once', async () => {
    await buildingStreetAddress(await building(), {})

    expect(api.forward).toHaveBeenCalledTimes(1)
  })

  it('answers nothing where Geocoding knows no street address for the building', async () => {
    api.forward.mockResolvedValue({ features: [] })
    expect(await buildingStreetAddress(await building(), {})).toBeNull()

    api.forward.mockRejectedValue(new Error('500'))
    expect(await buildingStreetAddress(await building(), {})).toBeNull()
  })

  // Mapbox places some buildings on a street with no house number, and Geocoding then has no
  // numbered address for them at all. The street stands in, but only the same street in the same
  // town: the second answer for this hall was a Croydon Road in another town.
  describe('a building on a street with no house number', () => {
    const hall = {
      name: 'Croydon Town Hall',
      place_formatted: 'Croydon, CR0 1NX, United Kingdom',
      full_address: 'Katharine St, Croydon, CR0 1NX, United Kingdom',
      address: 'Katharine St',
      context: { place: { name: 'Croydon' } },
    }
    const street = (name: string, town: string) =>
      ({ properties: { name, context: { place: { name: town } } } }) as unknown as GeocodingFeature
    const katharine = street('Katharine Street', 'Croydon')
    const elsewhere = street('Croydon Road', 'Wallington')
    const pickHall = async () => {
      api.suggest.mockResolvedValue({ suggestions: [hall] })

      return buildingStreetAddress((await buildingSuggestions('hall', { sessionToken: 's' }))[0], {
        country: 'GB',
      })
    }

    beforeEach(() => {
      api.forward.mockImplementation(async (_query, { types }) =>
        types.has('address') ? { features: [] } : { features: [elsewhere, katharine] },
      )
    })

    it('stores the street, from a storable lookup, passing over one in another town', async () => {
      expect(await pickHall()).toBe(katharine)
      expect(api.forward).toHaveBeenLastCalledWith(
        hall.full_address,
        expect.objectContaining({ permanent: true, country: 'GB' }),
      )
      expect([...api.forward.mock.calls[1][1].types]).toEqual(['street'])
    })

    it('answers nothing where no street in the town is the one named', async () => {
      api.forward.mockImplementation(async (_query, { types }) =>
        types.has('address') ? { features: [] } : { features: [elsewhere] },
      )

      expect(await pickHall()).toBeNull()
    })
  })
})

describe('buildingPoint', () => {
  const building = async () => (await buildingSuggestions('library', { sessionToken: 's' }))[0]

  // Retrieve ends the visitor's Search Box session, which is how the pair bills as one.
  it('retrieves the building by its own id, in the visitor’s session', async () => {
    api.retrieve.mockResolvedValue({
      features: [{ geometry: { coordinates: [-123.1155, 49.2797] } }],
    })

    expect(await buildingPoint(await building(), 'session-1')).toEqual([-123.1155, 49.2797])
    expect(api.retrieve).toHaveBeenCalledWith(
      expect.objectContaining({ mapbox_id: library.mapbox_id }),
      expect.objectContaining({ sessionToken: 'session-1' }),
    )
  })

  // The pick waits for this, and keeps Geocoding's point without it.
  it('answers nothing rather than failing or holding the pick up', async () => {
    api.retrieve.mockRejectedValue(new Error('500'))
    expect(await buildingPoint(await building(), 's')).toBeNull()

    api.retrieve.mockResolvedValue({ features: [] })
    expect(await buildingPoint(await building(), 's')).toBeNull()

    vi.useFakeTimers()
    api.retrieve.mockReturnValue(new Promise(() => {}))

    const answered = buildingPoint(await building(), 's')

    await vi.advanceTimersByTimeAsync(5000)
    expect(await answered).toBeNull()
    vi.useRealTimers()
  })
})

describe('atPoint', () => {
  it('moves an answer to the point and keeps its ids and address', () => {
    const address = {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [1, 2] },
      properties: {
        mapbox_id: 'addr',
        name: '16 Ramsden Road',
        coordinates: { longitude: 1, latitude: 2, accuracy: 'rooftop' },
      },
    } as unknown as GeocodingFeature
    const moved = atPoint(address, [3, 4])

    expect(moved.geometry.coordinates).toEqual([3, 4])
    expect(moved.properties).toMatchObject({
      mapbox_id: 'addr',
      name: '16 Ramsden Road',
      coordinates: { longitude: 3, latitude: 4 },
    })
    expect(address.geometry.coordinates).toEqual([1, 2])
  })
})

describe('sameStreet', () => {
  const croydon = { street: 'Katharine St', town: 'Croydon' }
  const street = (name: string, town?: string) =>
    ({
      properties: { name, context: town ? { place: { name: town } } : {} },
    }) as unknown as GeocodingFeature

  // The two APIs abbreviate apart, and write a town's accents apart.
  it('matches across an abbreviation, case and accents', () => {
    expect(sameStreet(street('Katharine Street', 'Croydon'), croydon)).toBe(true)
    expect(
      sameStreet(street('Rue Saint-Éloi', 'Besançon'), {
        street: 'rue saint eloi',
        town: 'Besancon',
      }),
    ).toBe(true)
  })

  it('refuses another street, another town, or a street with no town', () => {
    expect(sameStreet(street('Croydon Road', 'Croydon'), croydon)).toBe(false)
    expect(sameStreet(street('Katharine Street', 'Millom'), croydon)).toBe(false)
    expect(sameStreet(street('Katharine Street'), croydon)).toBe(false)
  })

  // A house number leads some addresses, and says nothing about which street it is.
  it('reads the street by its first word, never a number', () => {
    expect(
      sameStreet(street('Church Street', 'Enfield'), { street: '66 Church St', town: 'Enfield' }),
    ).toBe(true)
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
