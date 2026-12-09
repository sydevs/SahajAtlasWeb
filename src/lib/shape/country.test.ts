import type { CountryTreeNode, RegionedFeature } from './country'

import { describe, it, expect } from 'vitest'

import {
  countryCodeOf,
  countryHasPrograms,
  countryOfPath,
  isoCountryCode,
  placeName,
  placeScopeKey,
  placeSearchScope,
  searchAreaOf,
  slugPlaceName,
} from './country'
import { indexRegions } from './hierarchy'

// A country is found by its own `isoCode` (SahajCloud#1360), never its slug: India's slug is not
// its code here, and Germany's names the wrong country. Iceland is deliberately absent — the "no
// programs" country the offer exists for. `as` is a two-letter slug at CITY level, standing in
// for a namesake country code (American Samoa), and Atlantis is a country with no code.
const regions: CountryTreeNode[] = [
  { id: 1, slug: 'gb', level: 'country', isoCode: 'GB' },
  { id: 2, slug: 'cambridgeshire', level: 'region', parent: 1, isoCode: 'GB-CAM' },
  { id: 3, slug: 'cambridge', level: 'city', parent: 2 },
  { id: 4, slug: 'at', level: 'country', isoCode: 'DE' },
  { id: 5, slug: 'berlin', level: 'city', parent: 4 },
  { id: 6, slug: 'as', level: 'city', parent: 1 },
  { id: 7, slug: 'india', level: 'country', isoCode: 'IN' },
  { id: 8, slug: 'atlantis', level: 'country' },
]

const at = (regionId: number): RegionedFeature => ({ properties: { region: { id: regionId } } })

describe('countryHasPrograms', () => {
  it('is false for a country absent from the region tree', () => {
    // The headline case: Iceland has no node, so it has no programs by definition —
    // NOT "no region restriction" the way an unknown slug reads in the filter matcher.
    expect(countryHasPrograms(regions, [at(3)], 'IS')).toBe(false)
  })

  it('is true when an event sits on the country node itself', () => {
    expect(countryHasPrograms(regions, [at(1)], 'GB')).toBe(true)
  })

  it('is true when the events only sit on descendant regions', () => {
    // A class pinned to a city two levels down still counts as its country's.
    expect(countryHasPrograms(regions, [at(3)], 'GB')).toBe(true)
  })

  it('is false when every event belongs to another country', () => {
    expect(countryHasPrograms(regions, [at(3), at(2)], 'DE')).toBe(false)
    expect(countryHasPrograms(regions, [at(5)], 'GB')).toBe(false)
  })

  it('finds the country by its own code, whatever its slug says', () => {
    expect(countryHasPrograms(regions, [at(7)], 'IN')).toBe(true)
    expect(countryHasPrograms(regions, [at(5)], 'DE')).toBe(true)
    expect(countryHasPrograms(regions, [at(5)], 'AT')).toBe(false)
  })

  it('is false for a country that carries no code', () => {
    expect(countryHasPrograms(regions, [at(8)], 'AT')).toBe(false)
  })

  it('accepts either case of the code', () => {
    expect(countryHasPrograms(regions, [at(3)], 'gb')).toBe(true)
    expect(countryHasPrograms(regions, [at(3)], 'Gb')).toBe(true)
  })

  it('is false for an empty feed, and for an empty tree', () => {
    expect(countryHasPrograms(regions, [], 'GB')).toBe(false)
    expect(countryHasPrograms([], [at(1)], 'GB')).toBe(false)
  })

  it('counts an online class listed under the country — it is still a program', () => {
    // Online events belong to no *place*, but the feed still files them
    // under a region, so a country whose only listing is an online class is
    // not empty and must not be offered its own website.
    expect(countryHasPrograms(regions, [at(1)], 'GB')).toBe(true)
  })

  it('only matches a COUNTRY node, never a namesake slug at another level', () => {
    // `as` is a city here. Without the level check its events would answer for
    // American Samoa, wrongly suppressing that country's offer.
    expect(countryHasPrograms(regions, [at(6)], 'AS')).toBe(false)
  })
})

describe('countryCodeOf', () => {
  it("is a country's own isoCode, normalized", () => {
    expect(countryCodeOf({ level: 'country', isoCode: 'gb' })).toBe('GB')
  })

  it('is nothing for a country the tree gave no usable code', () => {
    expect(countryCodeOf({ level: 'country', isoCode: null })).toBeUndefined()
    expect(countryCodeOf({ level: 'country', isoCode: 'GBR' })).toBeUndefined()
    expect(countryCodeOf(undefined)).toBeUndefined()
  })

  it('is nothing at every other level, so a namesake slug cannot borrow a code', () => {
    // `as` is a city here. A state carries a code of its own shape (`GB-CAM`), which names no
    // country either.
    expect(countryCodeOf({ level: 'city', isoCode: 'AS' })).toBeUndefined()
    expect(countryCodeOf({ level: 'region', isoCode: 'GB-CAM' })).toBeUndefined()
  })
})

describe('countryOfPath', () => {
  it('is the country node whose slug heads the route', () => {
    expect(countryOfPath('/gb/cambridgeshire/cambridge', regions)?.isoCode).toBe('GB')
    expect(countryOfPath('/india', regions)?.isoCode).toBe('IN')
  })

  it('is nothing on a route no country heads', () => {
    expect(countryOfPath('/', regions)).toBeUndefined()
    expect(countryOfPath('/search', regions)).toBeUndefined()
    expect(countryOfPath('/as', regions)).toBeUndefined()
    expect(countryOfPath(undefined, regions)).toBeUndefined()
    expect(countryOfPath('/gb', undefined)).toBeUndefined()
  })

  it('matches a slug however the address encodes it', () => {
    const tree = [{ id: 9, slug: 'österreich', level: 'country', isoCode: 'AT' }]

    expect(countryOfPath('/%C3%B6sterreich/wien', tree)?.isoCode).toBe('AT')
  })
})

describe('isoCountryCode', () => {
  it('normalizes a two-letter code to uppercase', () => {
    expect(isoCountryCode('is')).toBe('IS')
    expect(isoCountryCode('GB')).toBe('GB')
    expect(isoCountryCode('Fr')).toBe('FR')
  })

  it('rejects anything that is not two letters', () => {
    expect(isoCountryCode('USA')).toBeUndefined()
    expect(isoCountryCode('')).toBeUndefined()
    expect(isoCountryCode('u')).toBeUndefined()
    expect(isoCountryCode('12')).toBeUndefined()
    expect(isoCountryCode('u-s')).toBeUndefined()
    expect(isoCountryCode(null)).toBeUndefined()
    expect(isoCountryCode(undefined)).toBeUndefined()
  })

  it('stays anchored — this is the only gate on an attacker-supplied ?cc', () => {
    // The result indexes `COUNTRY_SITES` and becomes a path segment in the flag CDN
    // URL, so an unanchored future edit (`/^[A-Za-z]{2}/`) must fail loudly here
    // rather than quietly letting a separator or a newline through.
    expect(isoCountryCode('gb/')).toBeUndefined()
    expect(isoCountryCode('gb\n')).toBeUndefined()
    expect(isoCountryCode('gb.')).toBeUndefined()
    expect(isoCountryCode(' gb')).toBeUndefined()
  })
})

describe('placeSearchScope', () => {
  const liguria = {
    name: 'Liguria',
    bounds: [7.5, 43.78, 10.07, 44.68] as [number, number, number, number],
  }
  const AREA = 'area:7.5,43.78,10.07,44.68'

  it('restricts the search to the country being looked at', () => {
    expect(placeSearchScope('GB', undefined, 'Hampstead', undefined)).toEqual({ country: 'GB' })
  })

  it('drops the country for the one query that came back empty inside it', () => {
    expect(placeSearchScope('GB', undefined, 'Prague', { scope: 'GB', query: 'Prague' })).toEqual(
      {},
    )
  })

  it('keeps the country for every other query', () => {
    // The defect this holds: an unkeyed release let the typo that proves #34 hand every later
    // search the worldwide ranking, which puts Hampstead, Quebec above Hampstead, London.
    const released = { scope: 'GB', query: 'zzqqxx' }

    for (const query of ['Hampstead', 'zzqqx', ''])
      expect(placeSearchScope('GB', undefined, query, released)).toMatchObject({ country: 'GB' })
  })

  it('keeps the country once the visitor moves to another one', () => {
    expect(
      placeSearchScope('CZ', undefined, 'Prague', { scope: 'GB', query: 'Prague' }),
    ).toMatchObject({ country: 'CZ' })
  })

  it('stays worldwide where there is no country to stay in', () => {
    expect(placeSearchScope(undefined, undefined, 'Hampstead', undefined)).toEqual({
      country: undefined,
      bbox: undefined,
    })
  })

  it('narrows to a place page’s box inside its country', () => {
    expect(placeSearchScope('IT', liguria, 'Genova', undefined)).toEqual({
      country: 'IT',
      bbox: liguria.bounds,
    })
  })

  it('widens an empty area search straight to the world, not to the country', () => {
    expect(placeSearchScope('IT', liguria, 'Milano', { scope: AREA, query: 'Milano' })).toEqual({})
  })

  it('keeps the area once the visitor is on another place, though the query is the same', () => {
    // A release earned by the country's search is not the area's.
    expect(
      placeSearchScope('IT', liguria, 'Milano', { scope: 'IT', query: 'Milano' }),
    ).toMatchObject({ bbox: liguria.bounds })
  })

  it('names an area by its box, ahead of its country', () => {
    expect(placeScopeKey('IT', liguria)).toBe(AREA)
    expect(placeScopeKey('IT', undefined)).toBe('IT')
  })
})

describe('searchAreaOf', () => {
  const box = [7.5, 43.78, 10.07, 44.68] as [number, number, number, number]
  const nodes = [
    { id: 1, slug: 'it', level: 'country', bbox: [6.6, 35.5, 18.5, 47.1] as typeof box },
    { id: 2, slug: 'liguria', name: 'Liguria', level: 'region', parent: 1, bbox: box },
    { id: 3, slug: 'genova', name: 'Genova', level: 'city', parent: 2, bbox: box },
    { id: 4, slug: 'hall', name: 'Hall', level: 'venue', parent: 3, bbox: null },
    { id: 5, slug: 'nowhere', name: 'Nowhere', level: 'city', parent: 1, bbox: null },
    {
      id: 6,
      slug: 'fiji',
      name: 'Fiji',
      level: 'region',
      parent: 1,
      bbox: [177, -21, -178, -12] as typeof box,
    },
  ]
  const index = indexRegions(nodes)
  const area = (id: number) => searchAreaOf(index.byId.get(id)!, index)

  it('is a state’s or city’s own box, by its name', () => {
    expect(area(2)).toEqual({ name: 'Liguria', bounds: box })
    expect(area(3)).toEqual({ name: 'Genova', bounds: box })
  })

  it('is a venue’s city’s box', () => {
    expect(area(4)).toEqual({ name: 'Genova', bounds: box })
  })

  it('is none for a country, a place with no box, or a box over the antimeridian', () => {
    expect(area(1)).toBeNull()
    expect(area(5)).toBeNull()
    expect(area(6)).toBeNull()
  })
})

describe('placeName', () => {
  const countryName = (code: string) => ({ GB: 'United Kingdom' })[code]

  it("names a country in the visitor's language, whatever case its code arrives in", () => {
    expect(placeName({ countryCode: 'gb', name: 'UK' }, countryName)).toBe('United Kingdom')
  })

  it('names every other place by its own name', () => {
    expect(placeName({ name: 'Brighton' }, countryName)).toBe('Brighton')
    expect(placeName({ countryCode: 'east-sussex', name: 'East Sussex' }, countryName)).toBe(
      'East Sussex',
    )
  })

  it('falls through to the name when the lookup cannot place the code', () => {
    // A cold `Intl.DisplayNames`, or a code it does not know: the page still has a name to draw.
    expect(placeName({ countryCode: 'ZZ', name: 'Elsewhere' }, countryName)).toBe('Elsewhere')
    expect(placeName({ countryCode: 'GB', name: 'UK' }, undefined)).toBe('UK')
  })

  it('names nothing rather than something empty', () => {
    expect(placeName(undefined, countryName)).toBeUndefined()
    expect(placeName({ name: '' }, countryName)).toBeUndefined()
  })
})

describe('slugPlaceName', () => {
  // A real ICU lookup in miniature: `AS` is American Samoa, which is what makes the namesake
  // case below bite.
  const countryName = (code: string) =>
    ({ GB: 'United Kingdom', AS: 'American Samoa' })[code as 'GB' | 'AS']

  const country = (name?: string | null, isoCode: string | null = 'GB') => ({
    level: 'country',
    name,
    isoCode,
  })
  const city = (name?: string | null) => ({ level: 'city', name })

  it("prefers the visitor's own name for a country over the tree's", () => {
    // The drift this family exists to stop: four surfaces showed SahajCloud's own name while
    // the region page showed the visitor's.
    expect(slugPlaceName('gb', country('Great Britain'), countryName)).toBe('United Kingdom')
  })

  it('names a country by its own code, never its slug', () => {
    expect(slugPlaceName('uk', country('Great Britain'), countryName)).toBe('United Kingdom')
    expect(slugPlaceName('as', country('Great Britain'), countryName)).toBe('United Kingdom')
    expect(slugPlaceName('gb', country('Great Britain', null), countryName)).toBe('Great Britain')
    // A country the tree names nothing for reads as its own code, never its slug's letters.
    expect(slugPlaceName('as', country(null, 'AT'), () => undefined)).toBe('AT')
    expect(slugPlaceName('as', country(null, null), () => undefined)).toBe('As')
  })

  it('names every other place by its own data', () => {
    expect(slugPlaceName('cambridge', city('Cambridge'), countryName)).toBe('Cambridge')
  })

  // Slugs are unique across the whole tree, not per level, so a two-letter slug below country
  // level is a namesake. Reading it as a country code renamed the place after the country.
  it('leaves a namesake two-letter slug its own name', () => {
    expect(slugPlaceName('as', city('Åsa'), countryName)).toBe('Åsa')
    expect(slugPlaceName('as', { level: 'venue', name: 'Åsa Hall' }, countryName)).toBe('Åsa Hall')
  })

  it("falls back to the tree where the lookup declines the country's code", () => {
    // The loading chrome of a dead link passes no lookup at all, and `CountriesView` relies on
    // this arm too.
    expect(slugPlaceName('zz', country('Elbonia', 'ZZ'), countryName)).toBe('Elbonia')
    expect(slugPlaceName('gb', country('Great Britain'), undefined)).toBe('Great Britain')
  })

  it('reads a two-letter slug the tree does not name at all as its code', () => {
    // "GB", never "gb": a raw slug is a machine string.
    expect(slugPlaceName('gb', undefined, undefined)).toBe('GB')
    expect(slugPlaceName('gb', country(null), () => undefined)).toBe('GB')
  })

  it('makes any other unnamed slug readable', () => {
    expect(slugPlaceName('united-kingdom', undefined, countryName)).toBe('United Kingdom')
    expect(slugPlaceName('nova-lima', city(null), countryName)).toBe('Nova Lima')
  })

  it('reads an unnamed namesake slug as a place, not as a country code', () => {
    // `RegionNodeSchema` makes `name` nullish, so the namesake case survives the tree naming
    // nothing: the code rung has to answer the level too, or a city `as` reads "AS".
    expect(slugPlaceName('as', city(null), countryName)).toBe('As')
    expect(slugPlaceName('as', { level: 'venue', name: null }, countryName)).toBe('As')
  })

  it('never falls through to the raw slug', () => {
    for (const slug of ['gb', 'cambridge', 'nova-lima', 'x'])
      expect(slugPlaceName(slug, undefined, undefined)).not.toBe(slug)
  })
})
