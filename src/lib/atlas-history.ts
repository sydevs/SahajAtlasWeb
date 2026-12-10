import type { Location, NavigationType, Navigator, To } from 'react-router'
import type { SpelledRoute } from './shape/routing'

import { createPath, parsePath } from 'react-router'

import { canonicalCalendarRoute } from './shape/calendar-view'
import {
  LEGACY_FRAGMENT,
  ROUTE_PARAM,
  hrefFor,
  pathHrefFor,
  routeFromParam,
  routeFromPathname,
  routeToParam,
  spellingToRoute,
} from './shape/routing'

/**
 * A react-router `History` that keeps the widget's route in a query parameter on the host page
 * (#154).
 *
 * This is written by hand, instead of adapted from `createBrowserHistory`, because three of its
 * behaviours are wrong for an embed. Each is called out below: where the location is read from,
 * what `createHref` returns, and what happens to the host's own `history.state`.
 *
 * `Router` plus this object is what `unstable_HistoryRouter` does in fifteen lines.
 * `src/router.tsx` copies those, instead of importing an `unstable_` export, so nothing here
 * depends on a name react-router has reserved the right to change.
 */

/**
 * What `Router` and `AtlasRouter` need between them.
 *
 * This is declared here, instead of imported. react-router exports `Navigator` (what `Router`
 * consumes), but keeps `History` internal, and `AtlasRouter` additionally needs the three fields
 * a history exposes to drive React state. Structural typing means this still satisfies
 * `Navigator`, which is asserted below, so a drift in their contract fails the build instead of
 * at runtime.
 */
export type AtlasHistory = Navigator & {
  readonly action: NavigationType
  readonly location: Location
  createURL(to: To): URL
  /** The route the bare page names (L), which the shape reads and writes against. */
  readonly landing: string | undefined
  /**
   * Hands over the landing route once the client record has answered, which query mode cannot
   * know at boot: it mounts before the record. `undefined` settles it as none. A visitor who has
   * not moved sees the location become what the page now names, as a replace that writes no URL
   * entry.
   */
  adoptLanding(landing: string | undefined): void
  listen(fn: (update: { action: NavigationType; location: Location }) => void): () => void
}

/** Our slice of `history.state`, kept under one key so the host's own state is never disturbed. */
const STATE_KEY = '__sy_atlas'

type AtlasState = { usr?: unknown; key: string; idx: number }

/**
 * Mints an entry key.
 *
 * ⚠ **This is not decorative.** `Router` defaults `location.key` to the literal `"default"`, so a
 * history that does not mint one gives every entry the same key. `rememberCamera(location.key)`
 * (`config/store.ts`) then collapses an entire session's camera snapshots into a single bucket.
 * Back-navigation would restore the wrong viewport, and every test would stay green, because
 * nothing else in the app reads `key`.
 */
const mintKey = () => Math.random().toString(36).slice(2, 10)

/**
 * Split a widget route (`/search?center=1,2`) into the Location fields react-router wants.
 *
 * Every route entering the history passes here — the boot read, each push and replace, and a
 * popstate — so the legacy `?view=week` is rewritten to `/calendar/week` in one place. The old
 * shape therefore never reaches a reader, including the boot panel, which is what keeps it from
 * drawing the Month for an address that means the Week (#576).
 */
function toLocation(route: string, state: AtlasState): Location {
  const { pathname = '/', search = '', hash = '' } = parsePath(canonicalCalendarRoute(route))

  return { pathname, search, hash, state: state.usr ?? null, key: state.key }
}

/**
 * Where the route lives in the host's URL: the only difference between the two URL-backed modes.
 *
 * The history's mechanics stay identical either way. Both modes mint a key per entry, namespace
 * our slice of `history.state`, never write an identical URL, and keep the tree consistent when a
 * write is refused. Only *reading* the route out of a URL, and *composing* one back into it,
 * differ. So those two functions are the seam, instead of a second history.
 */
export type RouteShape = {
  /**
   * The route the URL names, read against the landing route (the bare page IS it). `alias` says
   * the URL spells a route in a form `href` would not write, so the caller replaces it.
   */
  read(win: Window, landing: string | undefined): SpelledRoute
  /** The absolute URL that would carry `route`. */
  href(win: Window, route: string, landing: string | undefined): string
}

/** `?atlas=/gb/london` on the host's own page — the default. */
export const queryShape: RouteShape = {
  read: (win, landing) => spellingToRoute(routeFromParam(win.location.search), landing),
  href: (win, route, landing) => hrefFor(win.location.href, route, landing),
}

/**
 * `/{prefix}/gb/london`: the host has dedicated a path subtree to the widget.
 *
 * ⚠ `read` returns `undefined` when the page is served outside `prefix`, and the caller falls back
 * to the boot route, instead of rendering nothing. `mountDecision` has already refused to enter
 * path mode at all if the first read misses. This covers a host that navigates their own SPA out
 * from under us afterwards.
 */
export const pathShape = (prefix: string): RouteShape => ({
  read: (win, landing) => {
    const spelled = routeFromPathname(win.location.pathname, prefix, win.location.search)

    return spelled === undefined
      ? { route: undefined, alias: false }
      : spellingToRoute(spelled, landing)
  },
  href: (win, route, landing) => pathHrefFor(win.location.href, route, prefix, landing),
})

export type QueryHistoryOptions = {
  /** Injected so the whole thing is drivable in a test without a global. */
  window?: Window
  /**
   * Where to start when the page's URL names no route and no landing route stands in for one.
   *
   * This is read on **every** location read, not just the first, and that is deliberate. Pressing
   * Back to an entry the host made, or that predates any widget navigation, lands on a URL with no
   * parameter. The right answer there is the route the widget booted at, not the root, which the
   * visitor never chose. An entry the widget wrote is different: with no landing route it writes
   * the world list as the bare page, so there the bare page IS the root.
   */
  initialPath: string
  /**
   * The route the bare page names (L): the script's `atlas` default, else the client's home
   * region. The URL never spells it out, and the world list takes `/world` while it exists.
   */
  landing?: string
  /**
   * Whether `landing` is final. It is where the script's `atlas` default outranks any region, and
   * where the client record is already in hand (path mode). It is not where the record is still to
   * come, in query mode with no default: the home region may yet turn `/world` into the world list
   * beside a landing route, so no URL is replaced until `adoptLanding` has the answer. Defaults
   * to true.
   */
  settled?: boolean
  /** Where the route lives. Defaults to the query parameter. */
  shape?: RouteShape
}

export function createQueryHistory({
  window: win = window,
  initialPath,
  landing: initialLanding,
  settled: initiallySettled = true,
  shape = queryShape,
}: QueryHistoryOptions): AtlasHistory {
  let landing = initialLanding
  let settled = initiallySettled

  // Moves the boot route into the URL's current shape and drops an old `#!/…` link.
  //
  // ⚠ The widget keeps the host's fragment on every write, so a `#!` left in place would outrank
  // a URL with no route of its own on every reload. In path mode this must also land before the
  // first read below, which takes the route from the pathname. A `#!/` fragment was only ever
  // this widget's, so it is ours to remove.
  if (LEGACY_FRAGMENT.test(win.location.hash)) {
    try {
      const url = new URL(shape.href(win, initialPath, landing))

      url.hash = ''
      win.history.replaceState(win.history.state, '', url)
    } catch {
      // An empty href (a route the shape refused), or a refused write in memory mode: only the
      // address bar keeps the old link.
    }
  }

  let index = 0
  let listener: ((update: { action: NavigationType; location: Location }) => void) | null = null

  /** Our state on the current entry, or `undefined` where the host made it or it predates us. */
  function storedState(): AtlasState | undefined {
    const raw = (win.history.state as Record<string, unknown> | null)?.[STATE_KEY]

    return raw && typeof raw === 'object' ? (raw as AtlasState) : undefined
  }

  /** Our state on the current entry, seeded if the host got here without us. */
  const currentState = (): AtlasState => storedState() ?? { key: mintKey(), idx: index }

  /**
   * **The host's own `history.state` is preserved, not replaced.**
   *
   * `createBrowserHistory` writes `{usr, key, idx}` as the *entire* state, discarding whatever the
   * host put there. On somebody else's page, that is not ours to do. On a `replace` we are
   * overwriting an entry the host created, and on a `push` we are adding one inside their stack
   * that their own router may later pop into. Namespacing under one key, and spreading the rest,
   * is the same courtesy the widget's old fragment writer extended to the fragment.
   */
  function writeState(next: AtlasState) {
    const host = (win.history.state as Record<string, unknown> | null) ?? {}

    return { ...host, [STATE_KEY]: next }
  }

  /**
   * Replaces an old spelling of a route with the canonical one: `?atlas=/nl` where `/nl` is the
   * landing route becomes the bare page, and `/world` with no landing route becomes the root.
   * The entry is replaced, never added, and a URL already canonical is not written.
   */
  function foldAlias(read: SpelledRoute) {
    if (!settled || !read.alias || read.route === undefined) return

    const url = shape.href(win, read.route, landing)

    if (!url || url === win.location.href) return

    try {
      win.history.replaceState(win.history.state, '', url)
    } catch {
      // A refused write leaves the old spelling in the address bar, which still reads the same.
    }
  }

  function readLocation(state = currentState()): Location {
    // The URL's route first, which is the landing route on the bare page, then the root for a bare
    // page the widget wrote, then `initialPath`. Never the root as a silent fallback — see
    // `initialPath`.
    const read = shape.read(win, landing)

    foldAlias(read)

    return toLocation(read.route ?? (storedState() ? '/' : initialPath), state)
  }

  let location = readLocation()
  let action: NavigationType = 'POP' as NavigationType

  function navigate(to: To, state: unknown, replace: boolean) {
    // Canonicalized here as well as in `toLocation`, so the URL this writes and the tree it tells
    // carry the same route. Built from the raw one, the address bar would keep `?view=week` under
    // a widget already showing `/calendar/week`.
    const route = canonicalCalendarRoute(typeof to === 'string' ? to : createPath(to))
    const url = shape.href(win, route, landing)

    // ⚠ Never write an identical URL. React-router will happily push a duplicate entry, and the
    // visible symptom is a Back press that appears to do nothing — the filter and sort writers
    // replace the URL on every edit, so this is reached constantly.
    const unchanged = url === win.location.href

    index = replace ? index : index + 1

    const next: AtlasState = { usr: state, key: replace ? location.key : mintKey(), idx: index }

    if (url && !(unchanged && replace)) {
      // A failed write must not desynchronise the tree from the URL: the location below is
      // updated either way, so the widget stays consistent with itself even where the host's
      // document refuses `pushState` mid-session.
      try {
        win.history[replace ? 'replaceState' : 'pushState'](writeState(next), '', url)
      } catch {
        // Nothing to report — the loader already probed writability at boot and would have chosen
        // memory mode. Reaching here means the page changed its mind, which is not actionable.
      }
    }

    action = (replace ? 'REPLACE' : 'PUSH') as NavigationType
    location = toLocation(route, next)
    listener?.({ action, location })
  }

  return {
    get action() {
      return action
    },
    get location() {
      return location
    },

    /**
     * **Absolute, on the host's origin.** This is the value react-router puts in every `<Link>`'s
     * `href`, so it is the single change that makes middle-click, "copy link address" and
     * open-in-new-tab work — the consequence #92 recorded and #142 left unaddressed. The reasoning
     * for absolute-over-relative is in `hrefFor`.
     */
    createHref(to: To) {
      return shape.href(win, typeof to === 'string' ? to : createPath(to), landing)
    },

    get landing() {
      return landing
    },

    adoptLanding(next: string | undefined) {
      const changed = next !== landing

      if (!changed && settled) return

      landing = next
      settled = true

      // Only a visitor who has not moved has a location the URL still decides. Past that, each
      // entry was written under the landing route it knew, and only what the links say changes.
      // shortcut: an entry written before the record answered reads as the landing route on Back,
      // not as the world list it was; write `/world` while unsettled if a visitor is seen to move
      // within that fetch.
      let moved = false

      if (index === 0) {
        const read = readLocation({ usr: location.state, key: location.key, idx: index })

        if (createPath(read) !== createPath(location)) {
          action = 'REPLACE' as NavigationType
          location = read
          moved = true
        }
      }

      if (changed || moved) listener?.({ action, location })
    },

    createURL(to: To) {
      return new URL(this.createHref(to))
    },

    // `encodeLocation` is intentionally absent. It is optional on `Navigator`, and the obvious
    // implementation, parsing what `createHref` returns, would hand back the host's pathname as
    // the location's. That would poison every route the app derives from `location.pathname`.

    push(to: To, state?: unknown) {
      navigate(to, state, false)
    },

    replace(to: To, state?: unknown) {
      navigate(to, state, true)
    },

    go(delta: number) {
      win.history.go(delta)
    },

    listen(fn: (update: { action: NavigationType; location: Location }) => void) {
      listener = fn

      const onPop = () => {
        // One read of our state, not two. `currentState()` mints a key when the entry has none —
        // a host-created entry, or one predating the widget — so calling it twice would mint two
        // and use only the first. This is harmless today, and exactly the kind of thing that
        // stops being harmless when someone starts trusting `idx`.
        const state = currentState()

        action = 'POP' as NavigationType
        location = readLocation(state)
        index = state.idx
        fn({ action, location })
      }

      win.addEventListener('popstate', onPop)

      return () => {
        win.removeEventListener('popstate', onPop)
        listener = null
      }
    },
  }
}

export { ROUTE_PARAM, routeToParam }
