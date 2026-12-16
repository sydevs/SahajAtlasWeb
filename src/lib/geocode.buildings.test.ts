import type { GeocodingFeature } from '@mapbox/search-js-core'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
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

/** A Geocoding answer, as `sameStreet` reads one: its own name, and the town it stands in. */
const street = (name: string, town?: string, layer: 'place' | 'locality' = 'place') =>
  ({
    properties: { name, context: town ? { [layer]: { name: town } } : {} },
  }) as unknown as GeocodingFeature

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

  // Mapbox's terms allow storing nothing a Search Box request answered, and `featureToPlace`
  // reads a feature's properties, so the suggestion's own id must not reach them — nor any other
  // part of the feature (#634).
  it('carries no Search Box id or context anywhere on the suggestion', async () => {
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
  const pick = async (suggestion: object) => {
    api.suggest.mockResolvedValue({ suggestions: [suggestion] })

    return buildingStreetAddress((await buildingSuggestions('place', { sessionToken: 's' }))[0], {
      country: 'GB',
    })
  }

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
      // No `context.street`: this is the suggestion shape where `address` does name the street,
      // so the composed street query comes out as `full_address` itself.
      address: 'Katharine St',
      context: { place: { name: 'Croydon' } },
    }
    const katharine = street('Katharine Street', 'Croydon')
    const elsewhere = street('Croydon Road', 'Wallington')

    beforeEach(() => {
      api.forward.mockImplementation(async (_query, { types }) =>
        types.has('address') ? { features: [] } : { features: [elsewhere, katharine] },
      )
    })

    it('stores the street, from a storable lookup, passing over one in another town', async () => {
      expect(await pick(hall)).toBe(katharine)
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

      expect(await pick(hall)).toBeNull()
    })
  })

  // Mapbox fills some buildings' `address` with the building's own name — "Balham Library Hall"
  // for a library on Ramsden Road — so `full_address` names no street, the address lookup finds
  // nothing or something elsewhere, and `context.street` is the only street there is.
  describe('a building whose address line names the building', () => {
    it('looks the street up by the one Mapbox names, not by the building', async () => {
      const balham = {
        name: 'Balham Library',
        place_formatted: 'London SW12 9BS, United Kingdom',
        full_address: 'Balham Library Hall, London SW12 9BS, United Kingdom',
        address: 'Balham Library Hall',
        context: { place: { name: 'London' }, street: { name: 'Ramsden Rd' } },
      }
      const ramsden = street('Ramsden Road', 'London')

      api.forward.mockImplementation(async (_query, { types }) =>
        types.has('address') ? { features: [] } : { features: [ramsden] },
      )

      expect(await pick(balham)).toBe(ramsden)
      expect(api.forward).toHaveBeenLastCalledWith(
        'Ramsden Rd, London SW12 9BS, United Kingdom',
        expect.objectContaining({ permanent: true, country: 'GB' }),
      )
    })

    // Measured: Geocoding answers this library's own address line with a close in another
    // borough, town London like the library's, so the town alone does not tell them apart.
    describe('and whose address answer is somewhere else', () => {
      const toyLibrary = {
        name: 'Lewisham Toy Library',
        place_formatted: 'London SE13 7EX, United Kingdom',
        full_address: 'Unit 46, London SE13 7EX, United Kingdom',
        address: 'Unit 46',
        context: { place: { name: 'London' }, street: { name: 'Molesworth St' } },
      }
      const unityClose = street('46 Unity Close', 'London')

      it('refuses that answer, and takes the street instead', async () => {
        const molesworth = street('Molesworth Street', 'London')

        api.forward.mockImplementation(async (_query, { types }) =>
          types.has('address') ? { features: [unityClose] } : { features: [molesworth] },
        )

        expect(await pick(toyLibrary)).toBe(molesworth)
      })

      // A street answer stands at the street's own point, so a door behind the near-miss beats
      // one — and Mapbox bills the request, not the answers, so the lookup asks for several.
      // ⚠ This stub honours `limit`, since that is the subject: asking for one answer would get
      // the near-miss alone, refuse it, and fall through to the street.
      it('takes a numbered address ranked behind it, rather than the street', async () => {
        const door = street('46 Molesworth Street', 'London')

        api.forward.mockImplementation(async (_query, { limit }) => ({
          features: [unityClose, door].slice(0, limit),
        }))

        expect(await pick(toyLibrary)).toBe(door)
        expect(api.forward).toHaveBeenCalledTimes(1)
      })
    })

    it('takes a numbered address that is on the building’s own street', async () => {
      const clapham = {
        name: 'Clapham Library',
        place_formatted: 'London SW4 7DB, United Kingdom',
        full_address: '91 Clapham High St, London SW4 7DB, United Kingdom',
        address: '91 Clapham High St',
        context: { place: { name: 'London' }, street: { name: 'Clapham High St' } },
      }
      const high = street('91 Clapham High Street', 'London')

      api.forward.mockResolvedValue({ features: [high] })

      expect(await pick(clapham)).toBe(high)
      expect(api.forward).toHaveBeenCalledTimes(1)
    })
  })
})

describe('sameStreet', () => {
  const croydon = { street: 'Katharine St', town: 'Croydon' }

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

  // Outside a town Geocoding names the locality and no place, and this now gates the address
  // answer too — so reading `place` alone would say a village building has no street address.
  it('reads the town from the locality where there is no place', () => {
    expect(sameStreet(street('Katharine Street', 'Croydon', 'locality'), croydon)).toBe(true)
    expect(sameStreet(street('Katharine Street', 'Millom', 'locality'), croydon)).toBe(false)
  })

  // A house number leads some addresses, and says nothing about which street it is.
  it('never reads the street from a house number, however long', () => {
    expect(
      sameStreet(street('Church Street', 'Enfield'), { street: '66 Church St', town: 'Enfield' }),
    ).toBe(true)
    expect(
      sameStreet(street('Oak Street', 'Enfield'), { street: '1066 Oak St', town: 'Enfield' }),
    ).toBe(true)
  })

  // ⚠ The part a Romance address leads with is the street TYPE — rue, via, calle — so reading the
  // first one holds for every street in the right town, which leaves the town check #696 measured
  // as insufficient. The longest part reads the name instead.
  it('reads the street by its longest word, not the type word leading it', () => {
    const rivoli = { street: 'Rue de Rivoli', town: 'Paris' }

    expect(sameStreet(street('Rue de Rivoli', 'Paris'), rivoli)).toBe(true)
    expect(sameStreet(street('Rue Saint-Honoré', 'Paris'), rivoli)).toBe(false)
    expect(
      sameStreet(street('Avenue des Champs-Élysées', 'Paris'), {
        street: 'avenue des champs elysees',
        town: 'Paris',
      }),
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
