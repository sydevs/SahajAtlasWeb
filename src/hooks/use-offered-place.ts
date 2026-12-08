import { useMemo, useState } from 'react'
import { useLocation } from 'react-router'

import { useFilterCounts } from '@/hooks/use-filter-counts'
import { usePlaceName } from '@/hooks/use-place-name'
import { type EventFilters, type FilterFacets } from '@/lib/shape'

/** A place the filters offer: the one the results are narrowed to, or one just let go. */
export type OfferedPlace = { slug: string; name: string; pressed: boolean }

/**
 * The place a filter surface offers: the results' own, pressed, or the last one they were narrowed
 * to, unpressed, so it can be pressed back. It is forgotten once the visitor leaves these results
 * or searches another place, where it would narrow nothing they are looking at; a surface that
 * closes forgets it with its own state. Null until the place has a name.
 */
export function useOfferedPlace(answeredPlace: string | null): OfferedPlace | null {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const results = JSON.stringify([location.pathname, params.get('q'), params.get('center')])
  const [seen, setSeen] = useState<{ place: string; results: string } | null>(null)

  // While rendering, not in an effect, so no frame offers a place from other results.
  if (answeredPlace) {
    if (seen?.place !== answeredPlace || seen.results !== results) {
      setSeen({ place: answeredPlace, results })
    }
  } else if (seen && seen.results !== results) setSeen(null)

  const slug = answeredPlace ?? (seen?.results === results ? seen.place : null)
  const name = usePlaceName(slug)

  return slug && name ? { slug, name, pressed: answeredPlace !== null } : null
}

/** An offered place with how many classes it holds under the other answers. */
export type CountedPlace = OfferedPlace & { count?: number }

/**
 * The place a filter form leads with, counted. Pressed, the form's own count is the place's; let
 * go, the form counts the wider results, so the place is counted as if pressed.
 */
export function useCountedPlace(
  answeredPlace: string | null,
  filters: EventFilters,
  facets: FilterFacets | undefined,
): CountedPlace | null {
  const place = useOfferedPlace(answeredPlace)
  const letGo = place && !place.pressed ? place.slug : null
  const withPlace = useMemo(() => (letGo ? { ...filters, region: letGo } : null), [filters, letGo])
  const letGoCount = useFilterCounts(withPlace)?.counts.total

  return place && { ...place, count: letGo ? letGoCount : facets?.counts.total }
}
