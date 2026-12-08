import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { useFilterRecovery } from '@/hooks/use-filter-recovery'
import { type EventFilters, type FilterFacets, hasActiveFilters, ignoringRegion } from '@/lib/shape'

/**
 * The foot under every filter form — the drawer's, the Filters modal's and the side panel's: the
 * "nothing matches" line, Clear, the one removal that brings classes back, and the button that
 * leads on. Which of them leads is one rule rather than a copy per surface, since each surface
 * draws the same three buttons in its own footer shell.
 *
 * Each surface's footer shell is its own, so it comes in as `footer`, which is not called at all
 * where the foot has nothing to say: every answer open, classes to show and no way on. A shell
 * rendered empty would draw its border across a panel that needs none.
 */
export function FilterFoot({
  facets,
  value,
  onChange,
  footer,
  onClear,
  onDone,
  placeAnswered = false,
}: {
  facets: FilterFacets | undefined
  /** The surface's own footer, around the rows: a drawer's sticky bar, or the modal's. */
  footer: (rows: ReactNode) => ReactNode
  value: EventFilters
  onChange: (next: EventFilters) => void
  onClear: () => void
  /** The place is the visitor's own answer (`useFilterEditor`), so Clear counts it and takes it. */
  placeAnswered?: boolean
  /**
   * Where the foot leads once the answers are chosen. Takes whether anything is answered, since
   * the drawer shows the classes it narrowed and otherwise just closes. Absent beside the list the
   * answers already narrow.
   */
  onDone?: (answered: boolean) => void
}) {
  const { t } = useTranslation()
  const count = facets?.counts.total
  const answered = hasActiveFilters(placeAnswered ? value : ignoringRegion(value))
  const removal = useFilterRecovery(value, count === 0 ? facets?.recovery : undefined, onChange)
  // Nothing matches, and removing any one answer still finds nothing: Clear is the way out.
  const clearLeads = count === 0 && !removal
  // A removal or Clear is the way out of nothing matching; otherwise Done leads on.
  const done = count !== 0 && onDone

  if (count !== 0 && !answered && !done) return null

  return footer(
    <>
      {count === 0 && (
        <p className="w-full text-sm text-foreground" role="status">
          {t('filters.chrome.no_match')}
        </p>
      )}
      {answered && (
        <Button
          className={clearLeads ? 'flex-1' : undefined}
          color={clearLeads ? 'primary' : 'neutral'}
          variant={clearLeads ? 'solid' : 'flat'}
          onClick={onClear}
        >
          {t('filters.chrome.clear')}
        </Button>
      )}
      {removal && (
        <Button className="min-w-0 flex-1" color="primary" onClick={removal.apply}>
          <span className="truncate">{removal.label}</span>
        </Button>
      )}
      {done && (
        <Button
          className="flex-1"
          color={answered ? 'primary' : 'neutral'}
          variant={answered ? 'solid' : 'flat'}
          onClick={() => done(answered)}
        >
          {answered && count !== undefined
            ? t('filters.chrome.show_classes', { count })
            : t('common.chrome.close')}
        </Button>
      )}
    </>,
  )
}
