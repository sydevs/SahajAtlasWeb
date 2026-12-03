import type { FeatureCollection, Point, Position } from 'geojson'
import type { GeoFeature } from '@/types'

import { isOnline } from './event'
import { type RegionTreeNode, ancestorIds, indexRegions } from './hierarchy'
import { safePath } from './path'

import { centerOfBounds } from '@/lib/geo'

type PlaceNode = RegionTreeNode & { webPath?: string | null }

/** What one online marker carries to the map's click handler, as an in-person pin does. */
export type OnlinePlaceProperties = {
  /** The class's id where the place holds one, so a click opens it; else the place's first. */
  id: number
  /** The class's page, or the place's own online classes (`<region>/online`) where it holds several. */
  webPath: string | null
  count: number
}

/**
 * One marker per place holding online classes (#147 follow-up). An online class has no point, so
 * it stands at its city's centre: the centre of the in-person classes under it. A city holding
 * only online classes has none, so the nearest region above it that does stands in — often its
 * country. A class with no such region anywhere is left off.
 *
 * `located` is the whole feed, so a place's centre does not move with the filters; `online` is the
 * filtered online classes, the ones the map should show.
 */
export function onlinePlaces(
  located: readonly GeoFeature[],
  online: readonly GeoFeature[],
  regions: readonly PlaceNode[],
): FeatureCollection<Point, OnlinePlaceProperties> {
  const index = indexRegions(regions)
  // Each region's bounds over the in-person classes under it, as [west, south, east, north].
  const bounds = new Map<number, [number, number, number, number]>()

  for (const feature of located) {
    if (isOnline(feature.properties) || !feature.geometry) continue
    const [lng, lat] = feature.geometry.coordinates

    for (const id of ancestorIds(index, feature.properties.region.id)) {
      const box = bounds.get(id)

      if (!box) bounds.set(id, [lng, lat, lng, lat])
      else
        bounds.set(id, [
          Math.min(box[0], lng),
          Math.min(box[1], lat),
          Math.max(box[2], lng),
          Math.max(box[3], lat),
        ])
    }
  }

  const places = new Map<number, { point: Position; classes: GeoFeature[] }>()

  for (const feature of online) {
    if (!isOnline(feature.properties)) continue
    const at = ancestorIds(index, feature.properties.region.id).find((id) => bounds.has(id))

    if (at === undefined) continue
    const place = places.get(at) ?? { point: centerOfBounds(bounds.get(at)!), classes: [] }

    place.classes.push(feature)
    places.set(at, place)
  }

  return {
    type: 'FeatureCollection',
    features: [...places].map(([regionId, { point, classes }]) => {
      const [only] = classes
      const placePath = safePath(index.byId.get(regionId)?.webPath)

      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: point },
        properties: {
          id: only.properties.id,
          webPath:
            classes.length === 1
              ? (only.properties.webPath ?? null)
              : placePath
                ? `${placePath === '/' ? '' : placePath}/online`
                : null,
          count: classes.length,
        },
      }
    }),
  }
}
