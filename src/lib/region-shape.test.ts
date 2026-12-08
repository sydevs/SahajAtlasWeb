import type { RegionShape } from '@/types'

import { describe, expect, it } from 'vitest'

import { focusOf, outsideOf, shapeFrame } from './region-shape'

import { mockCountryRegion, mockLeafRegion, mockParentRegion } from '@/mocks/regions'

const square = (west: number, south: number, size: number): [number, number][][] => [
  [
    [west, south],
    [west + size, south],
    [west + size, south + size],
    [west, south + size],
    [west, south],
  ],
]

// France's shape, roughly: the mainland, Guiana and Réunion.
const france: RegionShape = {
  type: 'MultiPolygon',
  coordinates: [square(-5, 42, 10), square(-54, 2, 3), square(55, -21, 1)],
}

/** Twice a ring's signed area; positive is counter-clockwise. */
const winding = (ring: number[][]) =>
  ring.reduce((sum, [x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length]

    return sum + (x1 * y2 - x2 * y1)
  }, 0)

describe('shapeFrame', () => {
  it('fits the parts the classes reach, not the whole shape', () => {
    expect(shapeFrame(france, [2, 48, 3, 49])).toEqual([-5, 42, 5, 52])
    expect(shapeFrame(france, [-53, 4, 3, 49])).toEqual([-54, 2, 5, 52])
  })

  it('fits the largest part where no class reaches one, or there are none', () => {
    expect(shapeFrame(france, [100, 10, 101, 11])).toEqual([-5, 42, 5, 52])
    expect(shapeFrame(france, null)).toEqual([-5, 42, 5, 52])
  })
})

describe('outsideOf', () => {
  it('cuts every part out of the world, each hole wound against the world', () => {
    const { coordinates } = outsideOf(france).geometry

    expect(coordinates).toHaveLength(4)
    for (const hole of coordinates.slice(1))
      expect(Math.sign(winding(hole))).toBe(-Math.sign(winding(coordinates[0])))
  })
})

describe('focusOf', () => {
  const shape: RegionShape = { type: 'Polygon', coordinates: square(0, 52, 1) }

  it('outlines a country by its code, whatever its shape', () => {
    expect(focusOf({ ...mockCountryRegion, countryCode: 'gb', shape: null })).toEqual({
      level: 'country',
      countryCode: 'GB',
    })
  })

  it('outlines a state by its id, and not one without a shape', () => {
    expect(focusOf({ ...mockParentRegion, shape })).toEqual({
      level: 'region',
      id: mockParentRegion.id,
    })
    expect(focusOf({ ...mockParentRegion, shape: null })).toBeNull()
  })

  it('outlines no city', () => {
    expect(focusOf({ ...mockLeafRegion, shape })).toBeNull()
  })
})
