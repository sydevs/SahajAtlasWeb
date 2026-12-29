import type { FallbackActionsOptions } from './FallbackActions'
import type { FallbackPolicy } from './policy'
import type { ReactNode } from 'react'

import { useEffect, useRef } from 'react'
import clsx from 'clsx'

import { useFallbackActions } from './FallbackActions'

import { Alert } from '@/components/atoms/Alert/Alert'

/**
 * The wrapper every fallback surface renders into: a focusable region, named by its own message.
 *
 * It takes focus on mount, which keeps a keyboard user inside the widget — when a boundary trips
 * mid-session the card or link just activated has unmounted, so focus falls to `<body>` and the
 * next Tab would start at the top of the HOST page. It also announces the message, where a live
 * region would not: these fallbacks mount already holding their text.
 *
 * It steals focus only from `<body>`, or from nothing: a background refetch can throw while the
 * viewer is typing in the host page's own form, and moving their caret would be far worse than a
 * missed announcement.
 */
function FallbackRegion({
  message,
  className,
  children,
}: {
  message: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    const active = node?.ownerDocument.activeElement

    // `preventScroll` stops the browser scrolling every scrollable ancestor,
    // including the HOST document, to bring the widget into view. Without it, a
    // boot failure on a page where the widget sits below the fold would yank the
    // visitor's page down to it, uninvited.
    if (node && (!active || active === node.ownerDocument.body)) node.focus({ preventScroll: true })
  }, [])

  // `role="group"`: browsers ignore `aria-label` on the generic role, so the name set here would
  // never announce when focus lands. `outline-none`: the focus above is a screen-reader
  // affordance, not an interactive one, and the ring drew a box around the whole panel the moment
  // it mounted. Suppressing it is safe — `tabIndex={-1}` keeps this unreachable by Tab.
  return (
    <div
      ref={ref}
      aria-label={message}
      className={`outline-none ${className ?? ''}`}
      role="group"
      tabIndex={-1}
    >
      {children}
    </div>
  )
}

/**
 * Where a panel sits in a drawer's body: top-left, full width, where the content it stands in for
 * begins and where the reader's eye already is. It does not fill the body, which it may share with
 * what follows, such as the location prompt under an empty list.
 */
const PANEL_BODY = 'flex flex-col items-start px-gutter py-6 text-start'

/**
 * The whole-widget surface: it fills the embed when the app has no content to show yet, or has
 * lost it. A stalled boot and a failed boot share it, so they look the same one frame apart.
 */
export const APP_SURFACE = 'flex-center h-full w-full flex-col gap-3 bg-background p-10'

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
