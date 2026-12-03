import type { Position } from 'geojson'
import type { GeoFeature } from '@/types'

import { isOnline } from './event'
import { type RegionTreeNode, ancestorIds, indexRegions } from './hierarchy'
import { childRoute, safePath } from './path'

/** A region as the tree serves it, with SahajCloud's own point for it (sydevs/SahajCloud region points). */
export type PlacedRegion = RegionTreeNode & {
  webPath?: string | null
  latitude?: number | null
  longitude?: number | null
}

/** Where a set of online classes stands on the map: one marker, whatever the count. */
export type OnlinePlace = {
  regionId: number
  point: Position
  /** That place's online classes (`<place>/online`), for a marker holding several. */
  listPath: string | null
  /** The point is an in-person class's too, so its marker steps aside from that pin. */
  onVenue: boolean
}

const pointKey = ([lng, lat]: Position) => `${lng},${lat}`

/**
 * Each online class's place, by class id: the nearest region at or above its own that has a point
 * of its own — its city, as SahajCloud geocoded it. A class with no such region is left out.
 * Read off the whole feed, so no filter moves a place.
 */
export function onlinePlaces(
  feed: readonly GeoFeature[],
  regions: readonly PlacedRegion[],
): Map<number, OnlinePlace> {
  const index = indexRegions(regions)
  const venues = new Set<string>()
  const places = new Map<number, OnlinePlace>()
  const byClass = new Map<number, OnlinePlace>()

  for (const feature of feed) {
    if (!isOnline(feature.properties) && feature.geometry) {
      venues.add(pointKey(feature.geometry.coordinates))
    }
  }

  for (const feature of feed) {
    if (!isOnline(feature.properties)) continue
    const regionId = ancestorIds(index, feature.properties.region.id).find((id) => {
      const node = index.byId.get(id)

      return node?.latitude != null && node.longitude != null
    })

    if (regionId === undefined) continue
    let place = places.get(regionId)

    if (!place) {
      const node = index.byId.get(regionId)!
      const point = [node.longitude!, node.latitude!]
      const path = safePath(node.webPath)

      place = {
        regionId,
        point,
        listPath: path ? childRoute(path, 'online') : null,
        onVenue: venues.has(pointKey(point)),
      }
      places.set(regionId, place)
    }
    byClass.set(feature.properties.id, place)
  }

  return byClass
}
