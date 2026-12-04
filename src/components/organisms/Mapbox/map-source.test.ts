import type { GeoFeature } from '@/types'
import type { OnlinePlace } from '@/lib/shape'

import { describe, expect, it } from 'vitest'

import { toMapSource } from './map-source'

const LEEDS: OnlinePlace = {
  regionId: 3,
  point: [-1.55, 53.8],
  listPath: '/gb/leeds/online',
  onVenue: true,
}

const feature = (id: number, point: [number, number] | null, extra = {}): GeoFeature =>
  ({
    type: 'Feature',
    id,
    geometry: point && { type: 'Point', coordinates: point },
    properties: {
      id,
      eventType: point ? 'offline' : 'online',
      webPath: `/gb/leeds/${id}`,
      address: point ? { street: '1 Main St', city: 'Leeds' } : null,
      // A one-off session a year out, so the class is neither resting nor finished.
      schedule: { firstDate: new Date(Date.now() + 365 * 86_400_000).toISOString() },
      ...extra,
    },
  }) as unknown as GeoFeature

describe('toMapSource', () => {
  it('keeps an in-person class at its own point, counted once', () => {
    const [only] = toMapSource([feature(1, [-1.5, 53.8])], new Map()).features

    expect(only.geometry.coordinates).toEqual([-1.5, 53.8])
    expect(only.properties).toEqual({
      id: 1,
      webPath: '/gb/leeds/1',
      count: 1,
      online: false,
      vague: false,
      onVenue: false,
      inside: 1,
    })
  })

  it("draws a place's online classes as ONE feature carrying their count and the place's list", () => {
    const places = new Map([
      [20, LEEDS],
      [21, LEEDS],
    ])
    const online = toMapSource([feature(20, null), feature(21, null)], places).features

    expect(online).toHaveLength(1)
    expect(online[0].geometry.coordinates).toEqual([-1.55, 53.8])
    expect(online[0].properties).toMatchObject({
      count: 2,
      online: true,
      onVenue: true,
      webPath: '/gb/leeds/online',
    })
  })

  it('opens a lone online class itself, and counts only the classes the filters left', () => {
    const [only] = toMapSource([feature(20, null)], new Map([[20, LEEDS]])).features

    expect(only.properties).toMatchObject({ id: 20, count: 1, webPath: '/gb/leeds/20' })
  })

  it('marks a resting class as having no real place', () => {
    const [only] = toMapSource([feature(2, [-1.5, 53.8], { inactive: true })], new Map()).features

    expect(only.properties.vague).toBe(true)
  })

  it('drops an online class with no place, whatever address it still carries', () => {
    // The feed gives such a class geometry from the address it kept from an in-person past.
    const stale = feature(30, [2, 1], { eventType: 'online' })

    expect(toMapSource([stale], new Map()).features).toEqual([])
  })
})
