import type { GeoFeature } from '@/types'

import { describe, expect, it } from 'vitest'

import { type PlacedRegion, onlinePlaces } from './online-places'

// A country and a region with points of their own, Leeds and Hull under them; Leeds has a point,
// Hull none (a lookup that failed), and `nowhere` sits in no placed chain at all.
const REGIONS: PlacedRegion[] = [
  { id: 1, slug: 'gb', parent: null, webPath: '/gb', latitude: 54, longitude: -2 },
  { id: 2, slug: 'yorkshire', parent: 1, webPath: '/gb/yorkshire', latitude: 53.9, longitude: -1.2 }, // prettier-ignore
  { id: 3, slug: 'leeds', parent: 2, webPath: '/gb/yorkshire/leeds', latitude: 53.8, longitude: -1.55 }, // prettier-ignore
  { id: 4, slug: 'hull', parent: 2, webPath: '/gb/yorkshire/hull' },
  { id: 9, slug: 'nowhere', parent: null, webPath: '/nowhere' },
]

const feature = (
  id: number,
  region: number,
  point: [number, number] | null,
  eventType = point ? 'offline' : 'online',
): GeoFeature =>
  ({
    type: 'Feature',
    id,
    geometry: point && { type: 'Point', coordinates: point },
    properties: { id, eventType, region: { id: region } },
  }) as unknown as GeoFeature

describe('onlinePlaces', () => {
  it("stands an online class at its own city's point, one place shared by the city's classes", () => {
    const places = onlinePlaces([feature(20, 3, null), feature(21, 3, null)], REGIONS)

    expect(places.get(20)).toEqual({
      regionId: 3,
      point: [-1.55, 53.8],
      listPath: '/gb/yorkshire/leeds/online',
      onVenue: false,
    })
    // The same object, so the map draws the city's online classes as one marker.
    expect(places.get(21)).toBe(places.get(20))
  })

  it('climbs to the nearest region with a point when its own city has none', () => {
    expect(onlinePlaces([feature(30, 4, null)], REGIONS).get(30)?.regionId).toBe(2)
  })

  it('leaves out a class with no point anywhere above it, and every in-person class', () => {
    const places = onlinePlaces([feature(40, 9, null), feature(41, 3, [-1.5, 53.8])], REGIONS)

    expect([...places.keys()]).toEqual([])
  })

  it('ignores an online class’s stored address: its place is its region’s point', () => {
    const places = onlinePlaces([feature(50, 3, [10, 10], 'online')], REGIONS)

    expect(places.get(50)?.point).toEqual([-1.55, 53.8])
  })

  it('marks a place whose point is an in-person class’s too, so its marker steps aside', () => {
    const places = onlinePlaces([feature(60, 3, null), feature(61, 3, [-1.55, 53.8])], REGIONS)

    expect(places.get(60)?.onVenue).toBe(true)
  })
})
