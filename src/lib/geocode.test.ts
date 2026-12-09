import type { GeocodingFeature, GeocodingResponse } from '@mapbox/search-js-core'

import { describe, it, expect } from 'vitest'

import { answeredQuery, geocodeCountryCode, geocodeRegionIds } from './geocode'

// A geocoder result reduced to what the reader touches: its `feature_type` (only to
// distinguish the cases below — the read itself is level-independent by design) and
// its country context. This is cast at the boundary. The real GeocodingFeature
// carries a dozen fields the reader never looks at, and `country_code` is not on
// the SDK's context type at all (see geocode.ts).
const feature = (featureType: string, country?: Record<string, unknown>): GeocodingFeature =>
  ({
    properties: { feature_type: featureType, context: country ? { country } : {} },
  }) as unknown as GeocodingFeature

describe('geocodeCountryCode', () => {
  it('reads the code from a country-level result (its context describes itself)', () => {
    // Geocoding v6 includes a `country` context on a country result too, so the one
    // read covers this without a `feature_type` branch.
    expect(geocodeCountryCode(feature('country', { name: 'Iceland', country_code: 'is' }))).toBe(
      'IS',
    )
  })

  it('reads the code from a place-level result via its country context', () => {
    // Searching a town is the case the offer has to catch — the country comes from
    // the surrounding context, never from the feature itself.
    const reykjavik = feature('place', {
      name: 'Iceland',
      country_code: 'IS',
      country_code_alpha_3: 'ISL',
    })

    expect(geocodeCountryCode(reykjavik)).toBe('IS')
  })

  it('yields nothing when the result carries no country context', () => {
    // An ocean or other country-less feature, and a shape with no
    // `properties` at all, which the vendor types say cannot happen, but
    // the optional chaining survives.
    expect(geocodeCountryCode(feature('region'))).toBeUndefined()
    expect(geocodeCountryCode({} as GeocodingFeature)).toBeUndefined()
  })

  it('yields nothing for a malformed code rather than passing it on', () => {
    expect(geocodeCountryCode(feature('place', { country_code: 'USA' }))).toBeUndefined()
    expect(geocodeCountryCode(feature('place', { country_code: '' }))).toBeUndefined()
    expect(geocodeCountryCode(feature('place', { country_code: 42 }))).toBeUndefined()
    expect(geocodeCountryCode(feature('place', { name: 'Nowhere' }))).toBeUndefined()
  })
})

describe('geocodeRegionIds', () => {
  const picked = (featureType: string, mapboxId: string, placeId?: string): GeocodingFeature =>
    ({
      properties: {
        feature_type: featureType,
        mapbox_id: mapboxId,
        context: placeId ? { place: { mapbox_id: placeId, name: 'Town' } } : {},
      },
    }) as unknown as GeocodingFeature

  it.each(['locality', 'neighborhood', 'postcode'])('offers the town around a %s', (type) => {
    expect(geocodeRegionIds(picked(type, 'pick', 'london'))).toEqual(['pick', 'london'])
  })

  it.each(['place', 'district'])('never climbs from a %s', (type) => {
    expect(geocodeRegionIds(picked(type, 'pick', 'london'))).toEqual(['pick'])
  })

  it('yields nothing for a feature that carries no id', () => {
    expect(geocodeRegionIds({} as GeocodingFeature)).toEqual([])
    expect(geocodeRegionIds(picked('neighborhood', ''))).toEqual([])
  })
})

describe('answeredQuery', () => {
  const answered = (url?: string) =>
    answeredQuery({ type: 'FeatureCollection', features: [], url } as unknown as GeocodingResponse)
  const FORWARD = 'https://api.mapbox.com/search/geocode/v6/forward'

  it('reads the query as it was sent, spaces and all', () => {
    expect(answered(`${FORWARD}?q=Venezia%20&language=it`)).toEqual({
      query: 'Venezia ',
      bounded: false,
    })
  })

  it('counts a box or a country as bounding the search', () => {
    expect(answered(`${FORWARD}?q=Milano&bbox=8.7,44.38,9.1,44.52`)?.bounded).toBe(true)
    expect(answered(`${FORWARD}?q=Milano&country=it`)?.bounded).toBe(true)
  })

  it('answers nothing for a reverse lookup, which sends no query, or an answer with no request', () => {
    expect(
      answered('https://api.mapbox.com/search/geocode/v6/reverse?longitude=9&latitude=44'),
    ).toBe(undefined)
    expect(answered()).toBe(undefined)
  })
})
