import { DateTime } from 'luxon'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/components/atoms/Chip'
import { useEventFilters, useSetFilters } from '@/hooks/use-filters'
import { useFilterLabels } from '@/hooks/use-filter-labels'
import { usePlaceName } from '@/hooks/use-place-name'
import { useFilterButtonsShown } from '@/hooks/use-filter-buttons'
import { useLocale } from '@/hooks/use-locale'
import { formatTimePeriods } from '@/lib'
import { formatDate } from '@/lib/time'
import { type EventFilters, isDateRestricted, isTimeRestricted } from '@/lib/shape'

/**
 * The active filters, as a row of removable chips at the top of the search results: one chip per
 * filter type, with the day-of-week and language selections each collapsing into one, and each
 * chip's X clearing that filter immediately. It renders nothing when no filter is active, and
 * nothing beside the filter buttons, which already name every answer.
 *
 * Every chip here is one of the USER's own filters. The results list's automatic distance cut is
 * a segment boundary the list pages across, signposted by its own control at the foot of the list
 * (`revealRows` in `@/lib/shape/reveal`) — as a chip it read as a filter someone had chosen.
 */
export function ActiveFilterChips({
  filters,
}: {
  /** The filters to show, in place of the ones in the address. */
  filters?: EventFilters
}) {
  const menusShown = useFilterButtonsShown()
  const { t } = useTranslation()
  const { formatLocale } = useLocale()
  const applied = useEventFilters()
  // A view may show fewer than the URL holds: the calendar's place is its title, not a pill.
  const shown = filters ?? applied
  const { timeOfDay, dateRange, region } = shown
  const {
    setFormat,
    setCadence,
    setTimeOfDay,
    setDaysOfWeek,
    setLanguages,
    setDateRange,
    setRegion,
  } = useSetFilters()

  const labels = useFilterLabels(shown)
  const regionName = usePlaceName(region)

  const chips: { key: string; label: string; onRemove: () => void }[] = []

  if (regionName) {
    chips.push({ key: 'region', label: regionName, onRemove: () => setRegion(null) })
  }
  if (labels.format) {
    chips.push({
      key: 'format',
      label: labels.format,
      onRemove: () => setFormat('any'),
    })
  }
  if (labels.cadence) {
    chips.push({
      key: 'cadence',
      label: labels.cadence,
      onRemove: () => setCadence('any'),
    })
  }
  if (labels.days) {
    chips.push({
      key: 'days',
      label: labels.days,
      onRemove: () => setDaysOfWeek([]),
    })
  }
  if (isTimeRestricted(timeOfDay)) {
    chips.push({
      key: 'time',
      // This is empty when every period is selected, a whole-day cover. It then reads as "any time".
      label: formatTimePeriods(formatLocale, timeOfDay) || t('filters.chrome.any_time'),
      onRemove: () => setTimeOfDay([]),
    })
  }
  if (labels.languages) {
    chips.push({
      key: 'languages',
      label: labels.languages,
      onRemove: () => setLanguages([]),
    })
  }
  if (isDateRestricted(dateRange)) {
    const fmt = (iso: string) => formatDate(DateTime.fromISO(iso), formatLocale, { weekday: false })
    const { start, end } = dateRange
    let label = ''

    if (start && end) label = t('filters.dates.pill_range', { start: fmt(start), end: fmt(end) })
    else if (start) label = t('filters.dates.pill_from', { date: fmt(start) })
    else if (end) label = t('filters.dates.pill_until', { date: fmt(end) })

    chips.push({ key: 'dates', label, onRemove: () => setDateRange({ start: null, end: null }) })
  }

  if (menusShown || chips.length === 0) return null

  return (
    <div className="flex flex-wrap gap-1.5 px-gutter pt-1 pb-2">
      {chips.map((chip) => (
        <Chip
          key={chip.key}
          closeLabel={t('filters.a11y.remove', { label: chip.label })}
          color="neutral"
          onClose={chip.onRemove}
        >
          {chip.label}
        </Chip>
      ))}
    </div>
  )
}
