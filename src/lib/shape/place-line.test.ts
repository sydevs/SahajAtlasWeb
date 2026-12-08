import type { PlaceAncestor } from '@/types'
import type { PlaceableEvent } from './place-line'

import { describe, expect, it } from 'vitest'

import { fullPlaceLine, hostedFromPlace, listPlaceLine, placeParts } from './place-line'

const countryName = (code: string) => ({ GB: 'United Kingdom', SG: 'Singapore' })[code]

const GB: PlaceAncestor = { id: 1, level: 'country', name: 'UK', isoCode: 'GB' }
const ENGLAND: PlaceAncestor = { id: 2, level: 'region', name: 'England', isoCode: 'GB-ENG' }
const LONDON: PlaceAncestor = { id: 3, level: 'city', name: 'London' }
const VENUE: PlaceAncestor = { id: 4, level: 'venue', name: 'Hampstead Centre' }

const heath: PlaceableEvent = {
  address: { street: '120 Heath St', city: 'London', postCode: 'NW3 1DR', country: 'GB' },
  region: { name: 'Hampstead Centre' },
  ancestry: [VENUE, LONDON, ENGLAND, GB],
}
const withBuilding: PlaceableEvent = {
  ...heath,
  address: { ...heath.address, venueName: 'Quaker Meeting House' },
}

const list = (event: PlaceableEvent, scope?: number, approximate = false) =>
  listPlaceLine(placeParts(event, countryName, { scope, approximate }))

describe('listPlaceLine', () => {
  it('names the street, town, state and country, the country in the visitor’s language', () => {
    expect(list(heath)).toBe('120 Heath St, London, England, United Kingdom')
  })

  it('leads with the building in place of the street', () => {
    expect(list(withBuilding)).toBe('Quaker Meeting House, London, England, United Kingdom')
  })

  it('drops a building the listing’s own title already names', () => {
    expect(
      listPlaceLine(
        placeParts(withBuilding, countryName),
        'Evening Meditation at Quaker Meeting House',
      ),
    ).toBe('120 Heath St, London, England, United Kingdom')
  })

  it('keeps a building the title names nothing of', () => {
    expect(listPlaceLine(placeParts(withBuilding, countryName), 'Saturday morning class')).toBe(
      'Quaker Meeting House, London, England, United Kingdom',
    )
  })

  it.each([
    ['a country', GB.id, '120 Heath St, London, England'],
    ['a state', ENGLAND.id, '120 Heath St, London'],
    ['a city', LONDON.id, '120 Heath St'],
    ['a venue', VENUE.id, '120 Heath St'],
  ])('leaves out what %s’s page already names', (_, scope, line) => {
    expect(list(heath, scope)).toBe(line)
  })

  it('hides nothing for a scope the class is not under', () => {
    expect(list(heath, 99)).toBe('120 Heath St, London, England, United Kingdom')
  })

  it('names no building or street for a place standing for its town', () => {
    expect(list(withBuilding, undefined, true)).toBe('London, England, United Kingdom')
  })

  it('names no town for a class filed under the page’s own region with no address town', () => {
    const filed: PlaceableEvent = {
      address: { street: '12 Mill Rd', country: 'GB' },
      region: { name: 'England' },
      ancestry: [ENGLAND, GB],
    }

    expect(list(filed, ENGLAND.id)).toBe('12 Mill Rd')
  })

  it('keeps the address’s own town there, which the page never names', () => {
    const filed: PlaceableEvent = {
      address: { street: '12 Mill Rd', city: 'Brighton', country: 'GB' },
      region: { name: 'England' },
      ancestry: [ENGLAND, GB],
    }

    expect(list(filed, ENGLAND.id)).toBe('12 Mill Rd, Brighton')
  })

  it('names no state for a city filed straight under its country', () => {
    expect(list({ ...heath, ancestry: [LONDON, GB] })).toBe('120 Heath St, London, United Kingdom')
  })

  it('names the country from the address where the tree is not to hand', () => {
    expect(list({ ...heath, ancestry: undefined })).toBe('120 Heath St, London, United Kingdom')
  })

  it('says a city-state once', () => {
    const singapore: PlaceableEvent = {
      address: { street: '1 Raffles Pl', city: 'Singapore', country: 'SG' },
      ancestry: [
        { id: 10, level: 'city', name: 'Singapore' },
        { id: 11, level: 'country', name: 'Singapore', isoCode: 'SG' },
      ],
    }

    expect(list(singapore)).toBe('1 Raffles Pl, Singapore')
  })

  it('keeps a town the street already ends in once', () => {
    const brno: PlaceableEvent = { address: { street: '32 Cejl, Brno', city: 'Brno' } }

    expect(list(brno)).toBe('32 Cejl, Brno')
  })
})

describe('fullPlaceLine', () => {
  it('names the street, town and postcode, state and country, whatever the page', () => {
    expect(fullPlaceLine(placeParts(withBuilding, countryName))).toBe(
      '120 Heath St, London NW3 1DR, England, United Kingdom',
    )
  })

  it('names the town and the places above it for a place standing for its town', () => {
    expect(fullPlaceLine(placeParts(heath, countryName, { approximate: true }))).toBe(
      'London, England, United Kingdom',
    )
  })
})

describe('fullPlaceLine — the postcode', () => {
  it('cannot hide a city-state named twice', () => {
    const singapore: PlaceableEvent = {
      address: { street: '1 Raffles Pl', city: 'Singapore', postCode: '048616', country: 'SG' },
      ancestry: [
        { id: 10, level: 'city', name: 'Singapore' },
        { id: 11, level: 'country', name: 'Singapore', isoCode: 'SG' },
      ],
    }

    expect(fullPlaceLine(placeParts(singapore, countryName))).toBe('1 Raffles Pl, Singapore 048616')
  })

  it('follows a street that already ends in its town', () => {
    const brno: PlaceableEvent = {
      address: { street: '32 Cejl, Brno', city: 'Brno', postCode: '602 00' },
    }

    expect(fullPlaceLine(placeParts(brno, countryName))).toBe('32 Cejl, Brno 602 00')
  })
})

describe('hostedFromPlace', () => {
  const online: PlaceableEvent = {
    address: null,
    region: { name: 'London' },
    ancestry: [LONDON, ENGLAND, GB],
  }

  it('names the town and country, never the state', () => {
    expect(hostedFromPlace(online, countryName)).toBe('London, United Kingdom')
  })

  it('leaves out the country on its own page', () => {
    expect(hostedFromPlace(online, countryName, GB.id)).toBe('London')
  })

  it('keeps the town where the page names both', () => {
    expect(hostedFromPlace(online, countryName, LONDON.id)).toBe('London')
  })

  it('is undefined with nothing to name', () => {
    expect(hostedFromPlace({}, countryName)).toBeUndefined()
  })
})
