import { FallbackShell } from './FallbackShell'
import { useErrorDisplay, visibleActions } from './policy'

import { useReportForm } from '@/hooks/use-report-form'

export type ErrorFallbackProps = {
  /** Whatever was thrown, which need not be an Error. */
  error: unknown
  /** The ErrorBoundary's reset, wired through `ResetErrorBoundary` so a retry re-runs the query. */
  resetErrorBoundary?: () => void
  /** Leaves out the report action, for a surface where a report has nowhere to go. */
  unreportable?: boolean
}

/**
 * The app-level error-boundary fallback: the whole-widget screen, shown when the app fails to
 * boot at all. It classifies whatever was thrown and draws that state's row as `FallbackAlert`
 * does, centred on the widget's own surface, so one failure says and offers the same thing
 * wherever it surfaces. Inside a drawer use `FallbackAlert`.
 *
 * It offers nowhere to go: the drawer stack never mounted, so an onward link would change the URL
 * and leave this same screen on top of it. `visibleActions` restores the report in its place.
 */
export function ErrorFallback({ error, resetErrorBoundary, unreportable }: ErrorFallbackProps) {
  // It must never throw itself, so the thrown value is read through `useErrorDisplay` only.
  const { policy, message, reportContext } = useErrorDisplay(error)
  // Read unconditionally, then narrowed: `!unreportable && useReportForm().enabled` would
  // make the hook call itself conditional.
  const { enabled } = useReportForm()
  const actions = visibleActions(policy, {
    resettable: !!resetErrorBoundary,
    navigable: false,
    reportable: !unreportable && enabled,
  })

  return (
    // The modal host mounts outside this boundary (App.tsx), so the report still opens from here.
    <FallbackShell
      app
      actions={actions}
      message={message}
      policy={policy}
      reportContext={reportContext}
      resetErrorBoundary={resetErrorBoundary}
    />
  )
}
