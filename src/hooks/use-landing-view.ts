import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router'

import { useHomeRoute } from '@/config/routing'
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
 * settle it (the region the record names, a lone class's redirect) until the visitor first moves.
 * Called once per interface, which provides it (`LandingViewContext`).
 */
export function useTrackLandingView(): string | null {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const { route: homeRoute } = useHomeRoute()
  // The host chose the first route where it is the home view H, which the bare page names
  // (`homeRouteFor`: the script's `home`, else the client's home region), or where it is the root
  // while no home view is known. Any other is a visitor's — `/world`, a shared `?atlas=` link, an
  // address in path mode — bar an old link that spells H out, which reads as the bare page.
  const [landing, setLanding] = useState(() => {
    const hostRoute = homeRoute?.split(/[?#]/)[0]

    return (hostRoute ? isCanonicalPath(pathname, hostRoute) : pathname === '/') ? pathname : null
  })
  const following = useRef(landing !== null)

  useLayoutEffect(() => {
    if (!following.current) return

    // The record arrived beside the world list, which a home view leaves to a visitor's link.
    if (homeRoute && pathname === '/') {
      following.current = false
      setLanding(null)

      return
    }

    // Equal on the mount's own run, which reads as a POP and must not end the follow.
    if (pathname === landing) return
    if (navigationType === 'REPLACE') setLanding(pathname)
    else following.current = false
  }, [pathname, navigationType, landing, homeRoute])

  return landing
}
