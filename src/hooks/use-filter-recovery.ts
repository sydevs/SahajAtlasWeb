import { useTranslation } from 'react-i18next'

import { useFilterLabels } from '@/hooks/use-filter-labels'
import { type EventFilters, type FilterRecovery, hasActiveFilters } from '@/lib/shape'

/**
 * The way out of "No classes match": the one answer whose removal brings the most classes back,
 * named with what it brings back ("Remove Monday (3 classes)"), and the step that removes it.
 * Whoever draws it decides how it looks: a button at the foot of the filters, a link under a list.
 * `undefined` where no single removal brings any back (`bestRecovery`). `clearsAll` where it takes
 * the only answer, so Clear filters beside it would do the same thing.
 */
export function useFilterRecovery(
  filters: EventFilters,
  recovery: FilterRecovery | null | undefined,
  apply: (next: EventFilters) => void,
): { label: string; apply: () => void; clearsAll: boolean } | undefined {
  const { t } = useTranslation()
  // In a sentence, so the days in full: "Remove Monday".
  const labels = useFilterLabels(filters, 'long')

  if (!recovery) return undefined

  const next = { ...filters, ...recovery.patch }

  return {
    label: t('filters.chrome.widen', { label: labels[recovery.group], count: recovery.count }),
    apply: () => apply(next),
    clearsAll: !hasActiveFilters(next),
  }
}
