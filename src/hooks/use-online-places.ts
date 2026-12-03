import type { GeoFeature, RegionNode } from '@/types'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { geojsonQuery, regionsQuery } from '@/config/api'
import { type OnlinePlace, onlinePlaces } from '@/lib/shape'

// One answer per feed and tree, shared by the map, its controller and the class page.
const computed = new WeakMap<readonly GeoFeature[], WeakMap<readonly RegionNode[], Places>>()

type Places = ReadonlyMap<number, OnlinePlace>

const placesFor = (feed: readonly GeoFeature[], regions: readonly RegionNode[]): Places => {
  const byTree = computed.get(feed) ?? new WeakMap()
  const places = byTree.get(regions) ?? onlinePlaces(feed, regions)

  byTree.set(regions, places)
  computed.set(feed, byTree)

  return places
}

/**
 * Where each online class stands on the map, by class id (`onlinePlaces`). Cache only: the map
 * reads the feed and the tree, so this asks for neither. `undefined` until both have loaded.
 */
export function useOnlinePlaces(): Places | undefined {
  const { data: feed } = useQuery({ ...geojsonQuery(), enabled: false })
  const { data: regions } = useQuery({ ...regionsQuery(), enabled: false })

  return useMemo(
    () => (feed && regions ? placesFor(feed.features, regions) : undefined),
    [feed, regions],
  )
}
