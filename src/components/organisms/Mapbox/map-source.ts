import type { Feature, FeatureCollection, Point } from 'geojson'
import type { Geojson } from '@/types'

import { pointCoordinates } from '@/lib/geo'
import { type OnlinePlace, hasApproximatePlace, isOnline } from '@/lib/shape'

/** What the clustering `events` source carries per feature: the click handler's `id` and `webPath`. */
export type MapSourceProperties = {
  id: number
  webPath: string | null
  /** The classes the feature stands for, which the cluster bubbles add up (`clusterLayer`). */
  count: number
  online: boolean
  vague: boolean
  onVenue: boolean
  /** 1 inside the region in focus (and everywhere while nothing is), else 0; bubbles add it up. */
  inside: number
}

// Mapbox renders geometry and injects its own cluster properties. The click handler needs only
// `id` and `webPath`, so every other feed property is stripped before the collection reaches the
// vector source — the map is fed a lean source without a separate lean feed query.
//
// An online class has no point, so it stands at its place (`onlinePlaces`), and a place's online
// classes are ONE feature: points at the same spot never split out of a cluster, and their markers
// would stack where only the top one can be clicked. Its stored address, if any, is ignored — an
// online class keeps none on purpose, and one left over from an in-person past is not its place.
export function toMapSource(
  features: Geojson['features'],
  places: ReadonlyMap<number, OnlinePlace>,
  inFocus?: (feature: Geojson['features'][number]) => boolean,
): FeatureCollection<Point, MapSourceProperties> {
  const inside = (feature: Geojson['features'][number]) => (!inFocus || inFocus(feature) ? 1 : 0)
  const out: Feature<Point, MapSourceProperties>[] = []
  const online = new Map<OnlinePlace, Geojson['features']>()

  for (const feature of features) {
    if (isOnline(feature.properties)) {
      const place = places.get(feature.properties.id)

      if (place) online.set(place, [...(online.get(place) ?? []), feature])
      continue
    }
    const coordinates = pointCoordinates(feature.geometry)

    if (!coordinates) continue
    out.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates },
      properties: {
        id: feature.properties.id,
        webPath: feature.properties.webPath ?? null,
        count: 1,
        online: false,
        vague: hasApproximatePlace(feature.properties),
        onVenue: false,
        inside: inside(feature),
      },
    })
  }

  for (const [place, classes] of online) {
    const [only] = classes

    out.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: place.point },
      properties: {
        id: only.properties.id,
        // One class opens itself; several open the place's online list.
        webPath: classes.length === 1 ? (only.properties.webPath ?? null) : place.listPath,
        count: classes.length,
        online: true,
        vague: false,
        onVenue: place.onVenue,
        inside: Math.max(...classes.map(inside)),
      },
    })
  }

  return { type: 'FeatureCollection', features: out }
}
