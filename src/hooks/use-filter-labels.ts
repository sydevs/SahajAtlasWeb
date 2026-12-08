import type { TranslationKey } from '@/types/i18next'

import { useTranslation } from 'react-i18next'

import { useLocale } from '@/hooks/use-locale'
import {
  type EventFilters,
  type FilterRecovery,
  activeFilterCount,
  isDateRestricted,
} from '@/lib/shape'
import { weekdayNames } from '@/lib/time'

/**
 * Each answered question in words, as the filter buttons and tags name it ("Tue, Wed",
 * "Evening", "English, French"). An open question is ''. The tags take it except for times and
 * dates, which they spell out in full (hours, the range).
 *
 * `width` is the day names': short where space is tight, `long` where the answer sits in a
 * sentence, as the removal under an empty list does ("Remove Monday", `useFilterRecovery`).
 *
 * The full form's own fields (`SearchFilters/filter-blocks.tsx`) stay out, though
 * `LanguageChoices` names languages identically today: a field shows its value, where these
 * abbreviate to fit.
 */
export function useFilterLabels(
  filters: EventFilters,
  width: 'long' | 'short' = 'short',
): Record<FilterRecovery['group'], string> {
  const { t, formatLocale, languageLabel } = useLocale()
  const weekdays = weekdayNames(formatLocale, width)

  return {
    format: filters.format === 'any' ? '' : t(`common.format.${filters.format}`),
    days: filters.daysOfWeek.map((day) => weekdays[day - 1]).join(', '),
    time: filters.timeOfDay.map((period) => t(`filters.time.${period}`)).join(', '),
    cadence:
      filters.cadence === 'any'
        ? ''
        : t(`filters.cadence.${filters.cadence.toLowerCase()}` as TranslationKey),
    languages: filters.languages.map(languageLabel).join(', '),
    dates: isDateRestricted(filters.dateRange) ? t('filters.dates.label') : '',
  }
}

/**
 * "Filters", counting the answers once there are some: "Filters (2)". Two surfaces name that
 * button — the inline toolbar's collapsed form and the header's — and each counts its own
 * answers: the side filters leave the place out, since the place search asks it, unless it is the
 * results' own place, which their form offers to take back; the header counts whatever the view
 * hands it.
 */
export function useFiltersLabel(filters: EventFilters): { count: number; label: string } {
  // `useTranslation` rather than `useLocale`: the header's filter button renders in the loading
  // and error chrome, where a suspend blanks the widget (`views/shared.tsx`, `HEADER_CONTROL`).
  const { t } = useTranslation()
  const count = activeFilterCount(filters)

  return {
    count,
    label: count > 0 ? `${t('filters.chrome.title')} (${count})` : t('filters.chrome.title'),
  }
}
