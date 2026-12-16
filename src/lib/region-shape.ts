import type { Feature, Polygon, Position } from 'geojson'
import type { MapFocus } from '@/config/store'
import type { Bounds, Region, RegionShape } from '@/types'

import { bbox } from '@turf/bbox'
import { rewind } from '@turf/rewind'

/**
 * Map-only geometry over a country's or state's SahajCloud shape. Kept out of `geo.ts`, which the
 * eager fetchers import: only the lazy map reads a shape.
 */

const parts = (shape: RegionShape): Polygon[] =>
  shape.type === 'Polygon'
    ? [shape]
    : shape.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }))

/**
 * What a page framed by its place's shape fits: the parts its classes reach, or the largest part
 * where they reach none. The whole shape would frame France with Guiana and Réunion, and the United
 * States round the world from the Aleutians.
 */
export function shapeFrame(shape: RegionShape, classes: Bounds | null): Bounds {
  const boxes = parts(shape).map((part) => bbox(part) as Bounds)
  const reached = classes
    ? boxes.filter(
        ([w, s, e, n]) => w <= classes[2] && classes[0] <= e && s <= classes[3] && classes[1] <= n,
      )
    : []
  const biggest = (a: Bounds, b: Bounds) =>
    (b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a

  return reached.length
    ? reached.reduce((a, b) => [
        Math.min(a[0], b[0]),
        Math.min(a[1], b[1]),
        Math.max(a[2], b[2]),
        Math.max(a[3], b[3]),
      ])
    : boxes.reduce(biggest)
}

/**
 * The room left round a place's classes, as a share of their spread, so the map's size cannot
 * change what it shows. Karnataka set it (owner, 2026-12-16): its classes reach nearly every
 * border, and showing the whole state takes just under this on the southern side.
 */
const CLASS_MARGIN = 0.12

const withMargin = ([west, south, east, north]: Bounds): Bounds => {
  const x = (east - west) * CLASS_MARGIN
  const y = (north - south) * CLASS_MARGIN

  return [west - x, south - y, east + x, north + y]
}

/**
 * What a place's page fits: a country its shape, since its classes can all be in one state, and
 * any other place its classes. Each falls back to the other.
 */
export const regionFrame = ({
  level,
  bounds,
  shape,
}: Pick<Region, 'level' | 'bounds' | 'shape'>): Bounds | null => {
  if (shape && (level === 'country' || !bounds)) return shapeFrame(shape, bounds)

  return bounds && withMargin(bounds)
}

const WORLD: Position[] = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
]

/**
 * The world with the shape cut out, for the fade outside a state. `rewind` turns each hole against
 * the world's ring, which is how Mapbox tells a hole from a second polygon.
 *
 * shortcut: only each part's outer ring is cut, so an enclave inside a state is washed over too;
 * pass the inner rings through once a production state has one a viewer would notice.
 */
export const outsideOf = (shape: RegionShape) =>
  rewind({
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [WORLD, ...parts(shape).map((part) => part.coordinates[0])],
    },
  } satisfies Feature<Polygon>) as Feature<Polygon>

/** What a page framing this place outlines: a country, or a state with a shape; else nothing. */
export const focusOf = (region: Region): MapFocus | null => {
  if (region.level === 'country' && region.countryCode)
    return { level: 'country', countryCode: region.countryCode.toUpperCase() }
  if (region.level === 'region' && region.shape) return { level: 'region', id: region.id }

  return null
}
