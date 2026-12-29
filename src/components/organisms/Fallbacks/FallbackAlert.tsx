import type { ReactNode } from 'react'
import type { AlertAction } from '@/components/atoms/Alert'
import type { RecoveryOffer } from '@/hooks/use-recovery-offer'
import type { FallbackOffer } from './FallbackActions'
import type { FallbackShellProps } from './FallbackShell'
import type { FallbackKind } from './policy'

import { ErrorBoundary } from 'react-error-boundary'
import { FunnelX, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FallbackShell } from './FallbackShell'
import { useFallbackDisplay, visibleActions } from './policy'

import { useFilterCounts } from '@/hooks/use-filter-counts'
import { useEventFilters, useSetFilters } from '@/hooks/use-filters'
import { useFilterRecovery } from '@/hooks/use-filter-recovery'
import { useReportForm } from '@/hooks/use-report-form'
import { useRecoveryOffer } from '@/hooks/use-recovery-offer'
import { reportInternalError } from '@/lib/report'

// Counts only here: a list with classes has no removal to offer. Clear resets the answers, not
// the place, so a removal that takes the only answer does all of Clear and is offered alone (#736).
export function useFilterWaysOut(): AlertAction[] {
  const { t } = useTranslation()
  const { setFilters, clearFilters } = useSetFilters()
  const filters = useEventFilters()
  const removal = useFilterRecovery(filters, useFilterCounts(filters)?.recovery, setFilters)
  const clear = { label: t('filters.chrome.clear'), icon: FunnelX, onClick: clearFilters }

  if (!removal) return [clear]

  return [
    { label: removal.label, icon: X, onClick: removal.apply },
    ...(removal.clearsAll ? [] : [clear]),
  ]
}

/** The rung that needs no data at all, and so can always be offered. */
const COUNTRIES_OFFER: RecoveryOffer = { kind: 'countries', path: '/' }

/** Layer 2: the part that reads the recovery ladder, split out so a throw here costs only the
 *  offer and the field, never the sentence or the frame around it. */
function LadderedShell(props: FallbackShellProps) {
  return <FallbackShell {...props} offer={useRecoveryOffer()} />
}

/** Layer 2 for a list the filters emptied: its ways out read the feed, so they sit here too. */
function FilteredShell({ laddered, ...props }: FallbackShellProps & { laddered: boolean }) {
  const Shell = laddered ? LadderedShell : FallbackShell

  return <Shell {...props} filterActions={useFilterWaysOut()} />
}

export type FallbackAlertProps = {
  /** The geocoder for the search action, passed in because only a view knows its chrome has none. */
  children?: ReactNode
  /** Which row of `ERROR_POLICY` governs the copy, the register and the ways out. */
  kind: FallbackKind
  /**
   * The finished sentence, where the row's own names something only the caller knows: how far
   * "nearby" reached, or why a class cannot be joined.
   */
  message?: string
  /** The one thing offered next, when the caller knows better than the recovery ladder. */
  offer?: FallbackOffer
  /** An error boundary's reset, which adds Try again. */
  resetErrorBoundary?: () => void
  /** The thrown message the report carries. */
  reportContext?: string
}

/**
 * The one panel every state with no content renders: a dead link, a broken query, an empty list,
 * a list the filters emptied (issue #89). What it says and what it offers come from the state's
 * row in `ERROR_POLICY`, so those cannot drift apart: one sentence in a banner, and under it the
 * ways out as links. For a failure that takes the whole widget use `ErrorFallback`.
 *
 * Built in layers, because THE FALLBACK MUST NEVER THROW: a throw here would escape to the
 * app-level boundary and blank the whole widget inside someone else's page. Layer 1, copy and
 * policy, is pure and defaults to the `unknown` row. Layer 2, whatever reads data, sits behind
 * its OWN boundary and degrades to the floor rung, reporting why through `reportInternalError`.
 */
export function FallbackAlert({
  children,
  kind,
  message,
  offer,
  resetErrorBoundary,
  reportContext,
}: FallbackAlertProps) {
  const { policy, message: rowText } = useFallbackDisplay(
    kind,
    offer?.kind === 'country-site' ? { country: offer.name } : undefined,
  )
  const { enabled: reportEnabled } = useReportForm()
  const actions = visibleActions(policy, {
    resettable: !!resetErrorBoundary,
    searchable: !!children,
    reportable: reportEnabled,
  })
  const text = message ?? rowText
  const shared = {
    policy,
    message: text,
    reportContext: reportContext ?? text,
    resetErrorBoundary,
    actions,
    offer,
  }
  // Only a row that can SHOW a rung pays for resolving one: the empty-list notes render during
  // normal operation, where the ladder's cache reads would be pure waste. Hook order is
  // per-component, so the branch sits BETWEEN two components, not inside one.
  const laddered = actions.onward && !offer
  const Shell = laddered ? LadderedShell : FallbackShell
  const body = actions.filters ? (
    <FilteredShell {...shared} laddered={laddered}>
      {children}
    </FilteredShell>
  ) : (
    <Shell {...shared}>{children}</Shell>
  )

  // Nothing here reads data: the sentence and the caller's own offer.
  if (!laddered && !actions.filters) return body

  return (
    <ErrorBoundary
      fallbackRender={() => (
        // The floor keeps layer 1's retry and report, dropping what the ladder, the filters and
        // the geocoder contribute. A DATA failure, not a missing Router: this rung's own `Link`
        // would throw the same way, and a plain `<a href="/">` would navigate the HOST page away.
        <FallbackShell
          {...shared}
          actions={{ ...actions, onward: true, filters: false, search: false }}
          offer={COUNTRIES_OFFER}
        />
      )}
      onError={(cause) => reportInternalError(cause, 'FallbackAlert')}
    >
      {body}
    </ErrorBoundary>
  )
}
