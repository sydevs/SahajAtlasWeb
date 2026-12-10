import { createContext, useContext } from 'react'

/**
 * This is how to turn a widget route into a URL a human can be given. See #154.
 *
 * This is a CONTEXT, not a field on `WidgetMode`.
 * `WidgetMode` is a plain data object that stories spread over, in `views/story-harness.tsx`, to vary one axis at a time.
 * Putting a closure in it would invite a story to restate the shape and silently drop the resolver.
 * Issue #115 recorded exactly that mistake, when a story flipped `standalone` by accident.
 *
 * `undefined` means the widget's route is not in a URL at all, memory mode, where there is honestly nothing to hand out.
 * Callers must render no link, rather than a wrong one. `shareableUrl` already follows this rule.
 */
export type HrefFor = ((route: string) => string) | undefined

export const RoutingContext = createContext<HrefFor>(undefined)

/**
 * This returns the absolute URL for a widget route, or `undefined` where there is none.
 *
 * This is what makes a widget route linkable from anywhere in the tree, without re-reading `window.location`.
 * A second reading is how `linkable` and the address bar drifted apart in the first place. See #115.
 */
export const useHrefFor = (): HrefFor => useContext(RoutingContext)

/**
 * The route the page's own address shows (L), and how to hand the router one that arrives late.
 *
 * `route` is `undefined` with no landing route, and in every router that has none to offer: the
 * standalone page, and a story. `adopt` is then a no-op, so a caller never has to ask which.
 */
export type LandingRouteControl = {
  route: string | undefined
  adopt: (route: string | undefined) => void
}

export const LandingRouteContext = createContext<LandingRouteControl>({
  route: undefined,
  adopt: () => {},
})

export const useLandingRoute = (): LandingRouteControl => useContext(LandingRouteContext)
