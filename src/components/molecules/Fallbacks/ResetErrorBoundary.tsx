import type { ErrorBoundaryProps } from 'react-error-boundary'

import { ErrorBoundary } from 'react-error-boundary'
import { QueryErrorResetBoundary } from '@tanstack/react-query'

import { reportInternalError } from '@/lib/report'

export type ResetErrorBoundaryProps = ErrorBoundaryProps & {
  /**
   * What to call this boundary in a report. It rides along as the `atlas.context` tag, so a
   * Sentry issue names which surface failed without anyone reading a component stack. The default
   * suits the five in-drawer boundaries; the app-level one (`App.tsx`) names itself instead, since
   * "the widget failed to boot" and "a drawer failed to load" are not the same alert.
   */
  context?: string
}

/**
 * An `ErrorBoundary` whose reset actually re-runs the failed query. `resetErrorBoundary` alone
 * re-renders onto a query stuck in its error state, so "Try again" visibly does nothing; pairing
 * each with `QueryErrorResetBoundary`'s `reset` fixes it, and wiring it here means a new boundary
 * cannot be added without it (issue #89). No `Suspense` is bundled: call sites nest one differently.
 *
 * **It is also where an ordinary boundary trip becomes telemetry** (issue #108), so a boundary
 * added through it cannot forget to report. ⚠ Not every boundary does: `RootBoundary`, the
 * report-modal host in `App.tsx` and `FallbackPanel`'s floor report by hand, and the ones inside
 * `ReportIssueModal` and `MapSearch`'s `GeocoderBoundary` report nothing.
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
