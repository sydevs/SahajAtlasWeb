import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useAtlasNavigate } from '@/hooks/use-atlas-navigate'
import { useEventFilters } from '@/hooks/use-filters'
import {
  DEFAULT_FILTERS,
  type EventFilters,
  clearsBackToPlace,
  filtersToParams,
  ignoringRegion,
  listsFilteredClasses,
  pageRegion,
  regionIsAnswer,
} from '@/lib/shape'

/**
 * Which surface edits the filters: the `drawer` over a page (`<page>/filters`), or the `buttons`
 * beside the list on a computer. Both write the URL on every tap; they differ only in where an
 * answer lands, since the drawer is a page of its own and the buttons are not.
 */
export type FilterSurface = 'drawer' | 'buttons'

/**
 * The one reader and writer of the filters a visitor edits. Over a place page the filters are
 * scoped to that place without saying so in the URL, so an untouched `/gb/filters` still reads as
 * nothing chosen.
 */
export function useFilterEditor(surface: FilterSurface) {
  const location = useLocation()
  const navigate = useNavigate()
  const push = useAtlasNavigate()
  const applied = useEventFilters()
  const originRegion = pageRegion(location.pathname)
  const filters = useMemo(
    () => ({ ...applied, region: applied.region ?? originRegion }),
    [applied, originRegion],
  )
  const params = () => new URLSearchParams(location.search)
  const replace = (to: { pathname: string; search: string } | string) =>
    navigate(to, { replace: true, state: location.state })

  // The drawer, and the buttons over a list that shows filtered classes, stay where they are.
  // Elsewhere (the countries, a place page) the buttons open the results, so the list and the
  // map agree with what is chosen.
  const stays = surface === 'drawer' || listsFilteredClasses(location.pathname)

  const write = (next: EventFilters) => {
    if (!stays) {
      push({ pathname: '/search', search: filtersToParams(next, params()).toString() })

      return
    }
    // A page's own place is implied by its path, so the URL does not repeat it.
    const region = next.region === originRegion ? null : next.region

    replace({
      pathname: location.pathname,
      search: filtersToParams({ ...next, region }, params()).toString(),
    })
  }

  // Over the results, the place is the visitor's own answer, which the filters offer to take back;
  // a place page's place is the page.
  const answers = useMemo(
    () => (regionIsAnswer(location.pathname) ? filters : ignoringRegion(filters)),
    [filters, location.pathname],
  )

  return {
    filters,
    write,
    /** The answers the visitor chose, which the filters count, label and clear. */
    answers,
    /**
     * Clear resets the answers, the place too where it is one; a place page's own place stays,
     * since the visitor is still looking there. Results the buttons opened from a place's page go
     * back to it, as if never touched.
     */
    clear: () =>
      surface === 'buttons' && clearsBackToPlace(location, filters.region)
        ? push(-1)
        : write({ ...DEFAULT_FILTERS, region: answers.region ? null : filters.region }),
  }
}
