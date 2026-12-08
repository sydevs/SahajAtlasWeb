import type { OfferedPlace } from '@/hooks/use-offered-place'

import {
  DayFilter,
  FormatFilter,
  LanguageFilter,
  MoreFilters,
  PlaceFilter,
  TimeFilter,
} from './filter-blocks'

import { type EventFilters, type FilterFacets } from '@/lib/shape'

export type SearchFiltersProps = {
  /** The filter values the form edits. */
  value: EventFilters
  /** Called with the next filters on every change. */
  onChange: (filters: EventFilters) => void
  /** Live counts and relevance. Without them every group but Language shows, with no numbers. */
  facets?: FilterFacets
  /**
   * For a narrow panel beside the list: online or in person in a column, Day and Language as
   * dropdowns, and the time of day folded into "More filters".
   */
  compact?: boolean
  /**
   * The place the results are narrowed to, or were until the visitor let it go
   * (`useOfferedPlace`), with its count (`usePlaceCount`): the form leads with it, so it can be
   * taken back or pressed again.
   */
  place?: (OfferedPlace & { count?: number }) | null
}

/**
 * The whole event-filters form, in the order a visitor decides: online or in person, day, time of
 * day, language, then Frequency and Dates under "More filters". Where is the place search's
 * question, above the list; the form asks it only to take back a place the results were narrowed
 * to, or offer it back, ahead of the rest. It composes the same
 * blocks the filter buttons on a computer split between their menus (`filter-blocks.tsx`), so the
 * two always ask alike. Fully controlled: it edits `value` and reports every change.
 *
 * A question that cannot change the results in this scope is not asked, unless it is already
 * answered (`shownGroups`).
 */
export function SearchFilters({
  value,
  onChange,
  facets,
  compact = false,
  place,
}: SearchFiltersProps) {
  const block = {
    value,
    facets,
    compact,
    patch: (next: Partial<EventFilters>) => onChange({ ...value, ...next }),
  }

  return (
    <div className="flex flex-col gap-5">
      {place && <PlaceFilter {...block} place={place} />}
      <FormatFilter {...block} />
      <DayFilter {...block} />
      {!compact && <TimeFilter {...block} />}
      <LanguageFilter {...block} />
      <MoreFilters {...block} />
    </div>
  )
}
