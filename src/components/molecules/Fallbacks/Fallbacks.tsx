import { useTranslation } from 'react-i18next'

import { FallbackActions } from './FallbackActions'
import { FallbackRegion } from './FallbackRegion'
import { useErrorDisplay, visibleActions } from './policy'

import { Spinner } from '@/components/atoms/Spinner/Spinner'
import { Alert } from '@/components/atoms/Alert/Alert'
import { useReportForm } from '@/hooks/use-report-form'

/**
 * This is the whole-widget surface. It fills the embed when the app has no content to
 * show yet, or has lost its content.
 *
 * Both app-level fallbacks share this style. A stalled boot and a failed boot then look
 * the same to a viewer, one frame apart.
 *
 * The code keeps two separate components, not one, for a technical reason. `Suspense`
 * takes an ELEMENT (`fallback={<X/>}`). `ErrorBoundary` takes a COMPONENT TYPE, and calls
 * it with `FallbackProps`. A merged component would need an optional `error` prop to
 * branch at runtime. React already makes that distinction at the mount point. The merge
 * would also drag the policy table, the recovery ladder, and the report modal into the
 * loading spinner's render path.
 */
const APP_SURFACE = 'flex-center h-full w-full flex-col gap-3 bg-background p-10'

/** The spinner a boxed form shows while its code arrives. The full-window map form has `BootFallback`. */
export function LoadingFallback() {
  const { t } = useTranslation()

  return (
    <div className={APP_SURFACE}>
      {/* Use `srLabel`, not `label`. Screen readers announce it, but it does not draw
          on screen. A visible "Loading…"
          text adds nothing the spinner has not already said. Its height would also
          push the spinner off centre. */}
      <Spinner color="secondary" srLabel={t('common.a11y.loading')} />
    </div>
  )
}

export type ErrorFallbackProps = {
  /** Whatever was thrown — `unknown`, since a rejection need not be an Error. */
  error: unknown
  /** Supplied by the ErrorBoundary. Wired through `ResetErrorBoundary`, so a retry
   *  re-runs the failed query, instead of re-throwing its cached error. */
  resetErrorBoundary?: () => void
  /**
   * Whether a report has anywhere to go from this surface. `false` on the boot-time
   * surface in `Widget.tsx`, which renders above the modal's host and above the theme
   * root it portals into — so the action would open nothing there. The atlas's own
   * config still has the last word where this is true.
   */
  canReport?: boolean
}

/**
 * The app-level error-boundary fallback: the whole-widget screen, shown when the app
 * fails to boot at all. It must never throw itself. So the thrown value passes through
 * `useErrorDisplay`, rather than being read directly. The drawer's `FallbackPanel`
 * shares that hook and this action row. So one failure says and offers the same thing,
 * wherever it surfaces.
 *
 * `canNavigate: false` is an honest surface limit here, not a style choice. The drawer
 * stack never mounted, so an onward link would change the URL and leave this same
 * screen on top of it. `visibleActions` restores the report action in its place
 * instead.
 */
export function ErrorFallback({ error, resetErrorBoundary, canReport = true }: ErrorFallbackProps) {
  const { policy, message, reportContext } = useErrorDisplay(error)
  // Read unconditionally, then narrowed: `canReport && useReportForm().enabled` would
  // make the hook call itself conditional.
  const { enabled } = useReportForm()
  const actions = visibleActions(policy, {
    canRetry: !!resetErrorBoundary,
    canNavigate: false,
    canReport: canReport && enabled,
  })

  return (
    <FallbackRegion className={APP_SURFACE} message={message}>
      {/* Same one-column, one-width rule as the drawer body's shell. Same
          left-aligned banner inside a centred panel too. */}
      <div className="flex w-full max-w-xs flex-col items-start gap-3">
        <Alert
          className="w-full"
          color={policy.color}
          description={message}
          role={policy.color === 'danger' ? 'alert' : 'status'}
          textAlign="left"
        />
        {/* The modal host mounts outside this boundary (App.tsx). So the report
            action still works while this fallback is on screen. */}
        <FallbackActions
          actions={actions}
          reportContext={reportContext}
          resetErrorBoundary={resetErrorBoundary}
        />
      </div>
    </FallbackRegion>
  )
}
