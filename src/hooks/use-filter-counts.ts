import { useMemo } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { useFeed } from '@/hooks/use-feed'
import { distanceKm } from '@/lib/geo'
import { useRegionMatcher } from '@/hooks/use-region-matcher'
import { useSearchCountry } from '@/hooks/use-search-country'
import {
  type EventFilters,
  type FilterFacets,
  type FilterableEvent,
  bestRecovery,
  facetCounts,
  hasActiveFilters,
  isNearby,
  isOnline,
  pageRegion,
  parseCenter,
  scopeFacets,
} from '@/lib/shape'

/**
 * Live counts for the filter form, cut to the scope the visitor is in: a searched place's nearby
 * area plus online classes, by the results list's own rule (`isNearby`), else the selected region,
 * else the whole feed. `undefined` until the feed has loaded, when the form shows every group but
 * Language without numbers.
 */
export function useFilterCounts(filters: EventFilters): FilterFacets | undefined {
  const scope = useFilterScope(filters)

  // Judged with nothing picked, so answering one question never removes another from the form.
  const unfiltered = useMemo(() => (scope ? scopeFacets(scope) : undefined), [scope])

  return useMemo(() => {
    if (!scope || !unfiltered) return undefined
    // The place is the scope itself, never an answer, so unanswered filters count as the scope does.
    if (!hasActiveFilters(filters)) return unfiltered

    const counts = facetCounts(scope, filters)

    return {
      counts,
      relevance: unfiltered.relevance,
      recovery: counts.total === 0 ? bestRecovery(scope, filters) : undefined,
    }
  }, [scope, unfiltered, filters])
}

/**
 * The classes the counts are taken over, uncounted. Cheap beside `useFilterCounts`, so a surface
 * that only needs to know what the scope holds (the filter buttons, closed) reads this instead.
 * Null takes nothing, for a caller that counts only sometimes.
 *
 * A place page's unanswered filters still count that place, which the URL never names
 * (`listScope`), so the scope falls back to the page's own place.
 */
export function useFilterScope(filters: EventFilters | null): FilterableEvent[] | undefined {
  const [searchParams] = useSearchParams()
  const { pathname } = useLocation()
  const center = parseCenter(searchParams.get('center'))
  const centerKey = center?.join(',')
  const searchCountry = useSearchCountry()
  const matchesRegion = useRegionMatcher(
    filters === null ? null : (filters.region ?? pageRegion(pathname)),
  )
  const off = filters === null
  const { data: geojson } = useFeed()

  return useMemo(() => {
    if (!geojson || off) return undefined

    return geojson.features.flatMap(({ properties, geometry }) => {
      if (matchesRegion && !matchesRegion(properties)) return []
      if (!center) return [properties]

      const distance =
        isOnline(properties) || !geometry ? undefined : distanceKm(center, geometry.coordinates)

      return isNearby({ ...properties, distance }, searchCountry) ? [properties] : []
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `center` is rebuilt every render, so its string form stands in for it.
  }, [geojson, matchesRegion, centerKey, searchCountry, off])
}
