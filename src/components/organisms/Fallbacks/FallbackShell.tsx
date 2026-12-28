import type { FallbackActionsOptions } from './FallbackActions'
import type { FallbackPolicy } from './policy'
import type { ReactNode } from 'react'

import clsx from 'clsx'

import { useFallbackActions } from './FallbackActions'
import { APP_SURFACE, FallbackRegion, PANEL_BODY } from './FallbackRegion'

import { Alert } from '@/components/atoms/Alert/Alert'

export type FallbackShellProps = FallbackActionsOptions & {
  policy: FallbackPolicy
  message: string
  /** The geocoder, when the actions allow one. */
  children?: ReactNode
  /** Fills the whole widget, centred, in place of a drawer's body. */
  app?: boolean
}

/**
 * The presentation layer, with nothing that can fail: the sentence in its register, its ways out
 * as the banner's actions, and a field when handed one. Every fallback renders this, so no two
 * can look like different screens. ONE column at ONE width.
 */
export function FallbackShell({
  policy,
  message,
  app,
  children,
  ...actionProps
}: FallbackShellProps) {
  const waysOut = useFallbackActions(actionProps)

  return (
    <FallbackRegion className={app ? APP_SURFACE : PANEL_BODY} message={message}>
      <div className={clsx('flex w-full flex-col items-start gap-3', app && 'max-w-xs')}>
        <Alert
          actions={waysOut}
          className="w-full"
          color={policy.color}
          description={message}
          role={policy.color === 'danger' ? 'alert' : 'status'}
        />
        {/* The field carries its own prompt ("Or search for a place"), so it needs no label line
            above it. */}
        {actionProps.actions.search && children && <div className="w-full">{children}</div>}
      </div>
    </FallbackRegion>
  )
}
