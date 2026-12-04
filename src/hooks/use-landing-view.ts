import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router'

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
 * Whether the host chose the widget's first route: the root, which only the host's own home
 * redirect moves on from, or the route its embed opens on (`hostRoute`). Any other is a visitor's:
 * a shared `?atlas=` link, or an address in path mode or on the standalone page.
 */
const openedByHost = (pathname: string, hostRoute: string | undefined) =>
  pathname === '/' || (!!hostRoute && isCanonicalPath(pathname, hostRoute.split(/[?#]/)[0]))

/**
 * The landing view: the first route if the host chose it, followed through the replaces that
 * settle it (the home redirect, a lone class's redirect) until the visitor first moves. Called
 * once, from `useInterfaceBoot`, and provided by the interface that calls it.
 */
export function useTrackLandingView(hostRoute: string | undefined): string | null {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const [landing, setLanding] = useState(() =>
    openedByHost(pathname, hostRoute) ? pathname : null,
  )
  const following = useRef(landing !== null)

  useLayoutEffect(() => {
    // Equal on the mount's own run, which reads as a POP and must not end the follow.
    if (!following.current || pathname === landing) return
    if (navigationType === 'REPLACE') setLanding(pathname)
    else following.current = false
  }, [pathname, navigationType, landing])

  return landing
}
