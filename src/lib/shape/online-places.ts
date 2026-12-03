import type { Position } from 'geojson'
import type { GeoFeature } from '@/types'

import { isOnline } from './event'
import { type RegionTreeNode, ancestorIds, indexRegions } from './hierarchy'

import { centerOfBounds } from '@/lib/geo'

/**
 * Where each online class stands on the map, by id. An online class has no point, so it stands at
 * its city's centre: the centre of the in-person classes under that region. A city holding only
 * online classes has none, so the nearest region above it that does stands in — often its
 * country. A class with no such region anywhere above it is left out.
 *
 * Read off the whole feed, so a place's centre never moves with the filters.
 */
export function onlineCentres(
  feed: readonly GeoFeature[],
  regions: readonly RegionTreeNode[],
): Map<number, Position> {
  const index = indexRegions(regions)
  // Each region's bounds over the in-person classes under it, as [west, south, east, north].
  const bounds = new Map<number, [number, number, number, number]>()

  for (const feature of feed) {
    if (isOnline(feature.properties) || !feature.geometry) continue
    const [lng, lat] = feature.geometry.coordinates

    for (const id of ancestorIds(index, feature.properties.region.id)) {
      const box = bounds.get(id)

      bounds.set(
        id,
        box
          ? [
              Math.min(box[0], lng),
              Math.min(box[1], lat),
              Math.max(box[2], lng),
              Math.max(box[3], lat),
            ]
          : [lng, lat, lng, lat],
      )
    }
  }

  const centres = new Map<number, Position>()

  for (const feature of feed) {
    if (!isOnline(feature.properties)) continue
    const at = ancestorIds(index, feature.properties.region.id).find((id) => bounds.has(id))

    if (at !== undefined) centres.set(feature.properties.id, centerOfBounds(bounds.get(at)!))
  }

  return centres
}
