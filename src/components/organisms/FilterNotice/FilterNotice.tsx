import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { useFilterCounts } from '@/hooks/use-filter-counts'
import { useEventFilters, useSetFilters } from '@/hooks/use-filters'
import { useFilterRecovery } from '@/hooks/use-filter-recovery'
import { activeFilterCount } from '@/lib/shape'

export type FilterNoticeProps =
  | {
      /** The filters emptied the list. */
      kind: 'no-match'
    }
  | {
      /** The filters hide in-person classes in the area: `count`, exactly what clearing brings back. */
      kind: 'hidden'
      count: number
    }

/**
 * What a list of classes says about its filters, the same on every list:
 *
 * - `no-match`: one line saying nothing matches, then the ways out as links, stacked: the one
 *   removal that brings the most classes back, where a single one does, and Clear filters. The
 *   removal is offered here and nowhere else: the filters ask only what can narrow the classes
 *   here, so an empty set is reached by moving somewhere else after choosing. Where the removal
 *   takes the only answer it is Clear filters by another name, so it stands alone.
 * - `hidden`: one line after the list, "4 more classes in this area. Clear filters".
 *
 * Clear resets the answers, not the place: the visitor is still looking in the same place.
 */
export function FilterNotice(props: FilterNoticeProps) {
  const { t } = useTranslation()

  if (props.kind === 'no-match') return <NoMatch />

  return (
    <p className="px-gutter py-4 text-sm text-gray-11">
      {t('filters.chrome.more_area', { count: props.count })} <ClearLink />
    </p>
  )
}

/** Clear filters, as a link. */
function ClearLink() {
  const { t } = useTranslation()
  const { clearFilters } = useSetFilters()

  return (
    <Button color="primary" variant="link" onClick={clearFilters}>
      {t('filters.chrome.clear')}
    </Button>
  )
}

// Counts only here: a list with classes has no removal to offer.
function NoMatch() {
  const { t } = useTranslation()
  const { setFilters } = useSetFilters()
  const filters = useEventFilters()
  const removal = useFilterRecovery(filters, useFilterCounts(filters)?.recovery, setFilters)
  const clears = !removal || activeFilterCount(filters) > 1

  return (
    <div className="flex flex-col items-start gap-1 px-gutter py-4 text-sm" role="status">
      <p className="text-gray-11">{t('filters.chrome.no_match')}</p>
      {removal && (
        <Button color="primary" variant="link" onClick={removal.apply}>
          {removal.label}
        </Button>
      )}
      {clears && <ClearLink />}
    </div>
  )
}
