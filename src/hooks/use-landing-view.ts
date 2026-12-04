import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router'

import embed from '@/config/embed'
import { isCanonicalPath } from '@/lib/shape/path'

/**
 * The view the HOST opened the widget on, or null where a visitor's link did.
 *
 * The host's own page names that view — its `h1`, its copy — so the widget leaves out what would
 * repeat or undo it there: its own heading (`PlaceHeading`), and any climb out of it (`backStep`),
 * which would lead out of the place the host chose. A visitor's link keeps both: there Back is the
 * visitor's only way up.
 */
export const LandingViewContext = createContext<string | null>(null)

export const useLandingView = () => useContext(LandingViewContext)

/**
 * The landing view: the first route if the host chose it, followed through the replaces that
 * settle it (the home redirect, a lone class's redirect) until the visitor first moves. Called
 * once per interface, which provides it (`LandingViewContext`).
 *
 * The host chose the first route where it is the root, which only the host's own home redirect
 * moves on from, or the route its embed opens on. Any other is a visitor's: a shared `?atlas=`
 * link, or an address in path mode or on the standalone page.
 */
export function useTrackLandingView(): string | null {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const [landing, setLanding] = useState(() => {
    const { route, routeFromPage } = embed.config
    // A route from the page is a visitor's link, never the host's own default.
    const hostRoute = routeFromPage ? undefined : route?.split(/[?#]/)[0]

    return pathname === '/' || (!!hostRoute && isCanonicalPath(pathname, hostRoute))
      ? pathname
      : null
  })
  const following = useRef(landing !== null)

  useLayoutEffect(() => {
    // Equal on the mount's own run, which reads as a POP and must not end the follow.
    if (!following.current || pathname === landing) return
    if (navigationType === 'REPLACE') setLanding(pathname)
    else following.current = false
  }, [pathname, navigationType, landing])

  return landing
}
