import type { Geojson } from '@/types'

import { timePeriodRanges, type TimePeriod } from '@/lib/shape'
import { formatTimeRange, wallClock } from '@/lib/time'

/**
 * The selected time-of-day periods as hour ranges, written like a class's time
 * (`formatTimeRange`), for the filter form's readout and the active-filter chip. Empty string when
 * nothing is selected.
 */
export function formatTimePeriods(formatLocale: string, periods: readonly TimePeriod[]): string {
  return timePeriodRanges(periods)
    .map(([from, to]) => formatTimeRange(wallClock(from), wallClock(to), formatLocale))
    .join(' · ')
}

/** The distinct language codes the feed's classes are held in. */
export const feedLanguageCodes = (feed: Geojson | undefined): string[] => {
  const codes = new Set<string>()

  feed?.features.forEach((feature) =>
    feature.properties.languages.forEach((code) => codes.add(code)),
  )

  return [...codes]
}
