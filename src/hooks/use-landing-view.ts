import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { create } from 'zustand'

import embed from '@/config/embed'

/**
 * The view the HOST opened the widget on, or null where a visitor's link did.
 *
 * The host's own page names that view — its `h1`, its copy — so the widget leaves out what would
 * repeat or undo it there: its own heading (`PlaceHeading`), and Back (`BackButton`), which would
 * lead out of the place the host chose. A route from the page's `?atlas=` is a shared link or a
 * visitor's navigation, and keeps both: there Back is the visitor's only way up.
 */
export const useLandingView = create<{ path: string | null }>(() => ({ path: null }))

/**
 * Records the landing view: the first route, followed through the replaces that settle it (the
 * home redirect, a lone class's redirect) until the visitor first moves. Called once, from
 * `useInterfaceBoot`.
 */
export function useTrackLandingView() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const started = useRef(false)
  const moved = useRef(false)

  useLayoutEffect(() => {
    const fromHost = !embed.config.routeFromPage

    if (!started.current) {
      started.current = true
      useLandingView.setState({ path: fromHost ? pathname : null })

      return
    }
    if (moved.current || !fromHost || pathname === useLandingView.getState().path) return
    if (navigationType === 'REPLACE') useLandingView.setState({ path: pathname })
    else moved.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each path change is read once, with the navigation that made it
  }, [pathname])
}
