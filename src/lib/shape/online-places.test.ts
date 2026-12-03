import type { GeoFeature } from '@/types'

import { describe, expect, it } from 'vitest'

import { onlineCentres } from './online-places'

// A country, a region and two cities under it: Leeds holds in-person classes, Hull only online ones.
const REGIONS = [
  { id: 1, slug: 'gb', parent: null },
  { id: 2, slug: 'yorkshire', parent: 1 },
  { id: 3, slug: 'leeds', parent: 2 },
  { id: 4, slug: 'hull', parent: 2 },
  { id: 9, slug: 'nowhere', parent: null },
]

const feature = (id: number, region: number, point: [number, number] | null): GeoFeature =>
  ({
    type: 'Feature',
    id,
    geometry: point && { type: 'Point', coordinates: point },
    properties: { id, eventType: point ? 'offline' : 'online', region: { id: region } },
  }) as unknown as GeoFeature

const FEED = [feature(10, 3, [-1.6, 53.8]), feature(11, 3, [-1.4, 53.6])]

describe('onlineCentres', () => {
  it("stands each online class at its city's centre, one entry per class", () => {
    const centres = onlineCentres([...FEED, feature(20, 3, null), feature(21, 3, null)], REGIONS)

    expect([...centres]).toEqual([
      [20, [-1.5, 53.7]],
      [21, [-1.5, 53.7]],
    ])
  })

  it('stands a city with no in-person class at the nearest place above it that has one', () => {
    expect(onlineCentres([...FEED, feature(30, 4, null)], REGIONS).get(30)).toEqual([-1.5, 53.7])
  })

  it('leaves out a class with no placed region anywhere above it, and every in-person class', () => {
    expect([...onlineCentres([...FEED, feature(40, 9, null)], REGIONS)]).toEqual([])
  })
})
