import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { regionsQuery } from '@/config/api'
import { useFeed } from '@/hooks/use-feed'
import { useEventFilters } from '@/hooks/use-filters'
import { useSearchCountry } from '@/hooks/use-search-country'
import { countrySite } from '@/lib/country-sites'
import { countryHasPrograms, hasActiveFilters } from '@/lib/shape'

/** This is the country whose own website to offer, ready to become a `country-site` recovery
 *  rung on the events list's empty state, `FallbackPanel`. */
export type CountrySite = { countryCode: string; href: string }

/**
 * This returns the national website to offer for the searched country, or `undefined`. It is the
 * whole trigger for the country-website empty state (#82), composed in one place so the empty
 * state itself stays presentational, and mirrors `useRegionMatcher`: the same `['regions']` read
 * with a pure `@/lib/shape` predicate.
 *
 * Both cache-once reads warm at bootstrap through `api.warmCaches` and already have ungated
 * observers on this screen, so this adds no request — but they must be LOADED before it answers.
 * A cache miss read as a confirmed-empty country would offer a foreign website to someone whose
 * country does have classes.
 */
export const useCountrySite = (): CountrySite | undefined => {
  const filters = useEventFilters()
  const countryCode = useSearchCountry()
  const href = countrySite(countryCode)

  const { data: regions } = useQuery(regionsQuery())
  const { data: geojson } = useFeed()

  // This is memoized because the feed scan builds a region index and a subtree set.
  // This renders under a URL that changes with every filter and sort edit, so an unmemoized
  // scan would rebuild the whole index each time.
  return useMemo(() => {
    // `?cc` is written by the geocoder field or an accepted IP suggestion, so this is inert on
    // every surface but `/search`.
    if (!countryCode || !href || !regions || !geojson) return undefined
    // An empty list under active filters is explained by the filters, and that state owns the
    // "clear all" escape hatch, so the offer waits until they clear. A REGION filter also
    // re-points the query at another place, leaving `?cc` describing nothing that came back empty.
    if (hasActiveFilters(filters)) return undefined

    return countryHasPrograms(regions, geojson.features, countryCode)
      ? undefined
      : { countryCode, href }
  }, [countryCode, href, regions, geojson, filters])
}
