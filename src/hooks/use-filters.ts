import type { DateRange, EventCadence, EventFilters, EventFormat, TimePeriod } from '@/lib/shape'

import { useMemo } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import {
  DEFAULT_FILTERS,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  pageRegion,
} from '@/lib/shape'

// The applied event filters live in the URL query, the single source of truth.
// So a filtered view is linkable and shareable, and the map and list always agree on it.
// Read them with `useEventFilters`, and change them with `useSetFilters`.

/**
 * These are applied filters, parsed from the URL query.
 * This re-derives on any query change, including `?q`, `?bbox`, and `?center`.
 * That is off the map's true hot path.
 * Pan and zoom write the camera to zustand, never to the URL, so those never churn this.
 *
 * A place page's answers narrow that place, which its path names and its query does not, so the
 * list, the map's pins and the counts all read the place in. Unanswered, the page is its own list.
 */
export const useEventFilters = (): EventFilters => {
  const [searchParams] = useSearchParams()
  // Keyed on the place, not the path, so opening a page's filter drawer keeps the map's source.
  const place = pageRegion(useLocation().pathname)

  return useMemo(() => {
    const filters = filtersFromParams(searchParams)

    return place && hasActiveFilters(filters) ? { ...filters, region: place } : filters
  }, [searchParams, place])
}

/**
 * These are filter setters. They rewrite the current URL's filter params, while preserving the rest, `q`, `bbox`, and `center`.
 * Every filter surface writes through these. `setFilters` commits a whole set.
 * They write answers only: the place stays whatever the URL says, which a place page leaves to its path.
 * This uses `replace`, so tweaking a filter does not stack a history entry.
 *
 * The results list's reveal resets with any of these, with no reset call here.
 * The filters are part of `revealKey`, so an edited set simply is not the result set the stored count belongs to. See `use-reveal`.
 */
export const useSetFilters = () => {
  const [, setSearchParams] = useSearchParams()
  const location = useLocation()

  // This reads the CURRENT filters from `prev` inside the updater, not a render-time snapshot.
  // So a concurrent change cannot get clobbered.
  const update = (change: (filters: EventFilters) => EventFilters) =>
    // This carries `state` explicitly.
    // A `replace` without it would strip the entry's `atlasDepth` and break the drawer's history-aware dismissal.
    setSearchParams(
      (prev) => {
        const current = filtersFromParams(prev)

        return filtersToParams(
          { ...change(current), region: current.region },
          new URLSearchParams(prev),
        )
      },
      { replace: true, state: location.state },
    )

  return {
    setFilters: (filters: EventFilters) => update(() => filters),
    setFormat: (format: EventFormat) => update((filters) => ({ ...filters, format })),
    setCadence: (cadence: EventCadence) => update((filters) => ({ ...filters, cadence })),
    setTimeOfDay: (timeOfDay: TimePeriod[]) => update((filters) => ({ ...filters, timeOfDay })),
    setDaysOfWeek: (daysOfWeek: number[]) => update((filters) => ({ ...filters, daysOfWeek })),
    setLanguages: (languages: string[]) => update((filters) => ({ ...filters, languages })),
    setDateRange: (dateRange: DateRange) => update((filters) => ({ ...filters, dateRange })),
    clearFilters: () => update(() => DEFAULT_FILTERS),
  }
}
