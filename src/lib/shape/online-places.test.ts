import type { GeoFeature } from '@/types'

import { describe, expect, it } from 'vitest'

import { onlinePlaces } from './online-places'

// A country, a region and two cities under it: Leeds holds in-person classes, Hull only online ones.
const REGIONS = [
  { id: 1, slug: 'gb', parent: null, webPath: '/gb' },
  { id: 2, slug: 'yorkshire', parent: 1, webPath: '/gb/yorkshire' },
  { id: 3, slug: 'leeds', parent: 2, webPath: '/gb/yorkshire/leeds' },
  { id: 4, slug: 'hull', parent: 2, webPath: '/gb/yorkshire/hull' },
  { id: 9, slug: 'nowhere', parent: null, webPath: '/nowhere' },
]

const feature = (
  id: number,
  region: number,
  point: [number, number] | null,
  eventType: 'online' | 'offline' = point ? 'offline' : 'online',
): GeoFeature =>
  ({
    type: 'Feature',
    id,
    geometry: point && { type: 'Point', coordinates: point },
    properties: { id, eventType, region: { id: region }, webPath: `/gb/${id}` },
  }) as unknown as GeoFeature

const LEEDS_A = feature(10, 3, [-1.6, 53.8])
const LEEDS_B = feature(11, 3, [-1.4, 53.6])
const FEED = [LEEDS_A, LEEDS_B]

describe('onlinePlaces', () => {
  it("puts an online class at its city's centre, and a click on it opens the class", () => {
    const online = feature(20, 3, null)
    const { features } = onlinePlaces([...FEED, online], [online], REGIONS)

    expect(features).toHaveLength(1)
    expect(features[0].geometry.coordinates).toEqual([-1.5, 53.7])
    expect(features[0].properties).toEqual({ id: 20, webPath: '/gb/20', count: 1 })
  })

  it("gathers a place's online classes into one marker that opens their list", () => {
    const a = feature(20, 3, null)
    const b = feature(21, 3, null)
    const { features } = onlinePlaces([...FEED, a, b], [a, b], REGIONS)

    expect(features).toHaveLength(1)
    expect(features[0].properties).toEqual({
      id: 20,
      webPath: '/gb/yorkshire/leeds/online',
      count: 2,
    })
  })

  it('stands a city with no in-person class at the nearest place above it that has one', () => {
    const hull = feature(30, 4, null)
    const { features } = onlinePlaces([...FEED, hull], [hull], REGIONS)

    expect(features[0].geometry.coordinates).toEqual([-1.5, 53.7])
    expect(features[0].properties.webPath).toBe('/gb/30')
  })

  it('leaves off a class with no placed region anywhere above it, and every in-person class', () => {
    const lost = feature(40, 9, null)

    expect(onlinePlaces([...FEED, lost], [...FEED, lost], REGIONS).features).toEqual([])
  })

  it('shows only the online classes the filters leave, at centres from the whole feed', () => {
    const shown = feature(20, 3, null)
    const hidden = feature(21, 3, null)
    const { features } = onlinePlaces([...FEED, shown, hidden], [LEEDS_A, shown], REGIONS)

    expect(features[0].properties.count).toBe(1)
    expect(features[0].geometry.coordinates).toEqual([-1.5, 53.7])
  })
})
