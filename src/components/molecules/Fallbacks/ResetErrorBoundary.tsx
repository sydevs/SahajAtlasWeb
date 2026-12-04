import type { ErrorBoundaryProps } from 'react-error-boundary'

import { ErrorBoundary } from 'react-error-boundary'
import { QueryErrorResetBoundary } from '@tanstack/react-query'

import { reportInternalError } from '@/lib/report'

export type ResetErrorBoundaryProps = ErrorBoundaryProps & {
  /**
   * What to call this boundary in a report. It rides along as the `atlas.context`
   * tag, so a Sentry issue names which surface failed, without anyone reading a
   * component stack. The default suits the five in-drawer boundaries, which are all
   * one kind of thing. The app-level boundary (`App.tsx`) names itself instead. "The
   * widget failed to boot" and "a drawer failed to load" are not the same alert.
   */
  context?: string
}

/**
 * An `ErrorBoundary` whose reset actually re-runs the failed query.
 *
 * `resetErrorBoundary` alone re-renders the subtree onto a query still stuck in its
 * error state. That query throws again immediately, so "Try again" visibly does
 * nothing. Pairing every boundary with `QueryErrorResetBoundary`'s `reset` fixes that.
 * Wiring it here means a new boundary cannot be added without it (issue #89).
 *
 * This deliberately does NOT bundle a `Suspense`. Its call sites nest one
 * differently: outside the boundary, inside it, or not at all. Normalizing that would
 * move loading states nobody asked to move.
 *
 * **This is also where an ordinary boundary trip becomes telemetry** (issue #108).
 * Reporting lives here for the same reason `reset` does. One wiring covers every
 * boundary that goes through this component, and one added through it later cannot
 * forget to report. ⚠ Not every boundary does. `RootBoundary`, the report-modal host
 * in `App.tsx` and `FallbackPanel`'s floor are bare `ErrorBoundary`s that report by
 * hand. The one inside `ReportIssueModal` and `MapSearch`'s `GeocoderBoundary` report
 * nothing. A hand-written `onError` prop per call site would instead drift the moment
 * one call site got copied without it. Before this component
 * existed, the seam had five callers. Every one of them was a failure the code had
 * already caught and worked around by hand: a refused href, an unclaimable fragment, a
 * recovery ladder that could not resolve a rung, the fallback-of-the-fallback. Not one
 * was an ordinary boundary trip. So the failures a viewer actually sees produced no
 * signal at all.
 */
export function ResetErrorBoundary({
  children,
  context = 'view boundary',
  onError,
  onReset,
  ...props
}: ResetErrorBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          {...props}
          // COMPOSED, for the same reason as `onReset` below. A caller may also
          // want to know about the error. Swallowing that silently is the bug this
          // component exists to prevent. The seam decides everything else: whether
          // the failure's kind is worth an event, and what data may travel with
          // it.
          onError={(error, info) => {
            reportInternalError(error, context)
            onError?.(error, info)
          }}
          // COMPOSED, not overridden. A caller's own `onReset` has its own work to
          // do (EventView mints a fresh `lazy`, since React caches a rejected one
          // forever). Assigning `reset` over the spread would swallow that
          // silently. That is the exact dead-retry bug this component exists to
          // prevent.
          onReset={(details) => {
            reset()
            onReset?.(details)
          }}
        >
          {children}
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  )
}
