import { useMemo, useState } from 'react'
import { useLocation } from 'react-router'

import { useFilterCounts } from '@/hooks/use-filter-counts'
import { usePlaceName } from '@/hooks/use-place-name'
import { type EventFilters, type FilterFacets } from '@/lib/shape'

/**
 * A place the filters offer: the one the results are narrowed to, or one just let go. `count` is
 * how many classes it holds, and only a caller that asked to count it gets one.
 */
export type OfferedPlace = { slug: string; name: string; pressed: boolean; count?: number }

/**
 * The place a filter surface offers: the results' own, pressed, or the last one they were narrowed
 * to, unpressed, so it can be pressed back. It is forgotten once the visitor leaves these results
 * or searches another place, where it would narrow nothing they are looking at; a surface that
 * closes forgets it with its own state. Null until the place has a name.
 *
 * `counting` is what a filter form passes, which leads with the place and says what it holds:
 * pressed, the form's own count is the place's; let go, the form counts the wider results, so the
 * place is counted as if pressed.
 */
export function useOfferedPlace(
  answeredPlace: string | null,
  counting?: { filters: EventFilters; facets: FilterFacets | undefined },
): OfferedPlace | null {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const results = JSON.stringify([location.pathname, params.get('q'), params.get('center')])
  const [held, setHeld] = useState({ place: answeredPlace, results })

  // While rendering, not in an effect, so no frame offers a place from other results.
  const slug = answeredPlace ?? (held.results === results ? held.place : null)

  if (slug !== held.place || results !== held.results) setHeld({ place: slug, results })

  const name = usePlaceName(slug)
  const offered = slug && name ? { slug, name, pressed: answeredPlace !== null } : null
  const letGo = offered && !offered.pressed ? offered.slug : null
  const filters = counting?.filters
  const withPlace = useMemo(
    () => (filters && letGo ? { ...filters, region: letGo } : null),
    [filters, letGo],
  )
  const letGoCount = useFilterCounts(withPlace)?.counts.total

  if (!offered || !counting) return offered

  return { ...offered, count: letGo ? letGoCount : counting.facets?.counts.total }
}
