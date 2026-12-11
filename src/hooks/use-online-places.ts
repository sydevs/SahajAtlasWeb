import type { GeoFeature, RegionNode } from '@/types'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { geojsonQuery, regionsQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'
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
 * reads the feed and the tree, so this asks for neither. `undefined` while either is still to
 * come, `null` once one has failed with nothing cached, so a caller waiting on it can stop.
 */
export function useOnlinePlaces(): Places | null | undefined {
  const { locale } = useLocale()
  const feed = useQuery({ ...geojsonQuery(locale), enabled: false })
  const regions = useQuery({ ...regionsQuery(), enabled: false })
  const failed = feed.isError || regions.isError

  return useMemo(() => {
    if (feed.data && regions.data) return placesFor(feed.data.features, regions.data)

    return failed ? null : undefined
  }, [feed.data, regions.data, failed])
}
