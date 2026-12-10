import type { ReactNode } from 'react'
import type { AtlasHistory } from './lib/atlas-history'
import type { RouterMode } from './lib/shape/routing'

import { Router } from 'react-router'
import { useLayoutEffect, useMemo, useState } from 'react'

import { HomeRouteContext, RoutingContext } from './config/routing'
import { createQueryHistory, pathShape, queryShape } from './lib/atlas-history'

/**
 * The widget's router (#154).
 *
 * Wraps react-router's low-level `Router` with our own history, and owns the one decision about
 * where the route lives so that no view below ever asks. It is fifteen lines of state plumbing
 * copied from `unstable_HistoryRouter` rather than an import of it: `Router`, `RouterProps` and
 * `Navigator` are stable public API, and an `unstable_` export is a name react-router has reserved
 * the right to change under a widget that deploys evergreen.
 *
 * Three modes:
 *
 * - **query** — the route is `?atlas=…` on the host's own URL. The default, and the whole point:
 *   it is a real, indexable, shareable URL on the client's domain.
 * - **path** — the route is the pathname under a prefix the host serves as a subtree, e.g.
 *   `/map/gb/london`. Opt-in, and the prefix comes from the client record rather than from a
 *   parameter, so `Widget.tsx` resolves it before this mounts.
 * - **memory** — a degradation, taken when the URL cannot be written at all. The widget works; its
 *   route is simply not anywhere a visitor could copy, which is what `hrefFor` being `undefined`
 *   tells the tree.
 */
export type AtlasRouterProps = {
  mode: RouterMode
  /** Where to boot. Under query routing this is only the fallback when the URL names no route. */
  path: string
  /**
   * The embed's home view (H): the script's `home`, else the client's home region where it is
   * already known. The bare page address shows it, and nothing writes it.
   */
  home?: string
  /**
   * Whether `home` is final at mount. Defaults to path mode (the record is in hand) or a known
   * home. The standalone page is path mode at the root with the record still to come, and passes
   * `false`, so `AppShell` adopts the home region in place.
   */
  settled?: boolean
  /** The path prefix, required when `mode === 'path'` and meaningless otherwise. */
  prefix?: string
  children: ReactNode
}

/** Everything the tree renders from, read off the history as one value. */
const snapshot = (history: AtlasHistory) => ({
  action: history.action,
  location: history.location,
  home: history.home,
})

/** The memory branch: react-router's own `MemoryRouter` would do, but this keeps one code path. */
function useHistoryState(history: AtlasHistory) {
  const [state, setState] = useState(() => snapshot(history))

  // Layout effect, not effect: subscribing after paint would drop a navigation that happened
  // between render and commit. ⚠ A child's layout effect runs before this one, so `AppShell`
  // adopting a cached home region lands before the subscription does, with or without a move: it
  // catches up on what it missed.
  useLayoutEffect(() => {
    const unlisten = history.listen(() => setState(snapshot(history)))

    setState((seen) => {
      const now = snapshot(history)

      return seen.location === now.location && seen.home === now.home ? seen : now
    })

    return unlisten
  }, [history])

  return state
}

export default function AtlasRouter({
  mode,
  path,
  home,
  settled = mode === 'path' || home !== undefined,
  prefix = '',
  children,
}: AtlasRouterProps) {
  // Built once. A history recreated on re-render would reset the visitor to `path` every time the
  // locale changed — the failure the old `mount` ref existed to prevent, in a new place.
  // `path` is deliberately not a dependency: it is the boot route, and re-reading it would reset
  // the visitor on every re-render. `useState`'s initialiser is the honest expression of once.
  const [history] = useState(() =>
    createQueryHistory({
      initialPath: path,
      home,
      // Query mode mounts before the record, so with no script default the region is still to come.
      settled,
      shape: mode === 'path' ? pathShape(prefix) : queryShape,
    }),
  )

  const { action, location, home: homeRoute } = useHistoryState(history)

  // Memory mode has no URL to offer, and says so with `undefined` rather than a plausible-looking
  // string. `createHref` is read live off `window.location` so a host that rewrites their own query
  // (WordPress permalinks, an analytics param) is reflected in the next link we hand out.
  const resolve = useMemo(
    () => (mode === 'memory' ? undefined : (route: string) => history.createHref(route)),
    [mode, history],
  )

  // Memoised on the route, so only a changed home view renders its consumers again, and with
  // them every link to the root or to it. A new object per navigation would render `AppShell`
  // each time, which `Router`'s own memoised location context otherwise spares it.
  const homeControl = useMemo(
    () => ({ route: homeRoute, adopt: history.adoptHome }),
    [homeRoute, history],
  )

  return (
    <RoutingContext.Provider value={resolve}>
      <HomeRouteContext.Provider value={homeControl}>
        <Router location={location} navigationType={action} navigator={history}>
          {children}
        </Router>
      </HomeRouteContext.Provider>
    </RoutingContext.Provider>
  )
}
