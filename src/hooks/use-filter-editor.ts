import { useMemo } from 'react'
import { useLocation } from 'react-router'

import { useEventFilters, useSetFilters } from '@/hooks/use-filters'
import { DEFAULT_FILTERS, ignoringRegion, pageRegion } from '@/lib/shape'

/**
 * The one reader and writer of the filters a visitor edits: the drawer over a page
 * (`<page>/filters`) and the buttons beside the list alike narrow the page they are on, writing the
 * URL on every tap. Over a place page the filters are
 * scoped to that place without saying so in the URL, so an untouched `/gb/filters` still reads as
 * nothing chosen, and its counts are the place's.
 */
export function useFilterEditor() {
  const location = useLocation()
  const applied = useEventFilters()
  const { setFilters } = useSetFilters()
  const originRegion = pageRegion(location.pathname)
  const filters = useMemo(
    () => ({ ...applied, region: applied.region ?? originRegion }),
    [applied, originRegion],
  )

  return {
    filters,
    write: setFilters,
    /** The answers the visitor chose, which the filters count, label and clear: never the place. */
    answers: ignoringRegion(filters),
    /** Clear resets the answers and keeps the place, since the visitor is still looking there. */
    clear: () => setFilters({ ...DEFAULT_FILTERS, region: filters.region }),
  }
}
