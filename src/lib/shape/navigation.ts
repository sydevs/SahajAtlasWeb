/**
 * Where Back goes. The drawer stack is a pure function of the URL, but Back is history-aware:
 * every in-widget push stamps `location.state`, so Back steps back (`navigate(-1)`) through
 * in-widget history and climbs only for a fresh deep link, never popping the host page's own
 * history. Pure, with no react-router import, so the decision tests in isolation.
 */
import { type EventFilters, hasActiveFilters } from './filters'
import { ancestorIds, indexRegions } from './hierarchy'
import {
  type PlacePathOf,
  type StackEntry,
  parentOf,
  placedPathname,
  resolveStack,
  withQuery,
} from './path'

/**
 * The `state` shape we stamp on in-widget pushes (via the Link atom + useAtlasNavigate). A
 * structural climb (dismissing a fresh deep link) carries only `climbedFrom`: the page it left.
 */
export type AtlasNavState = { depth?: number; from?: string; climbedFrom?: string }

// `state` is `unknown` at the react-router boundary, and may be anything a host page put there,
// so every member is read as possibly anything.
const navState = (location: { state?: unknown }): { [K in keyof AtlasNavState]?: unknown } =>
  typeof location.state === 'object' && location.state !== null ? location.state : {}

// A stamped route, or `undefined` when the stamp is missing or not a string.
const stamp = (location: { state?: unknown }, key: 'from' | 'climbedFrom'): string | undefined => {
  const value = navState(location)[key]

  return typeof value === 'string' ? value : undefined
}

/**
 * Whether the entry before this one is `route`'s page, whatever its query: then a link between
 * two sibling views (a place's list and its calendar) steps back to it rather than stacking it
 * again behind Back.
 */
export const cameFrom = (location: { state?: unknown }, route: string): boolean =>
  atlasDepth(location) > 0 && stamp(location, 'from')?.split('?')[0] === route.split('?')[0]

/**
 * The in-widget history depth carried on a location's `state`. A fresh deep link
 * (or any navigation we did not stamp) has no numeric depth, so it reads as 0.
 */
export const atlasDepth = (location: { state?: unknown }): number => {
  const { depth } = navState(location)

  return typeof depth === 'number' ? depth : 0
}

/**
 * The `state` to stamp on an in-widget push, shared by the Link atom and `useAtlasNavigate` so
 * the two cannot diverge: one level deeper, and `from`, where the push left (query included), so
 * Back can name the entry `navigate(-1)` lands on. History can be moved through, never read.
 * Pair it with `rememberCamera(location.key)` at click time: Link stamps `state` at render, but
 * can only capture the live camera on click.
 */
export const atlasPushState = (location: {
  state?: unknown
  pathname: string
  search: string
}): AtlasNavState => ({
  depth: atlasDepth(location) + 1,
  from: `${location.pathname}${location.search}`,
})

/** What a climb reads to pass over places (`climbDestination`). Every member may be missing. */
export type ClimbInputs = {
  /** Slugs a climb passes over: venues, and places holding a single in-person class. */
  passable?: ReadonlySet<string>
  /** Each place's own address, so a typed or old address climbs the real ancestry. */
  pathOf?: PlacePathOf
  /** The view the host opened the widget on (`useLandingView`), which nothing climbs out of. */
  landing?: string | null
}

/**
 * The places a climb passes over:
 *
 * - a venue: a class page already names its venue ("Evening Meditation at Balham Library"),
 *   so "Back to Balham Library" reads as going nowhere. Back goes to the city instead.
 * - a place holding a single in-person class and nothing else, which would only open that
 *   class again (the `singleEventPath` such a place carries).
 */
export const passablePlaces = (
  regions: readonly { id: number; slug: string; level?: string | null; parent?: number | null }[],
  classes: readonly { region: { id: number }; online: boolean }[],
): Set<string> => {
  const index = indexRegions(regions)
  // How many classes sit under each place, and which places hold an in-person one.
  const count = new Map<number, number>()
  const inPerson = new Set<number>()

  for (const item of classes) {
    for (const id of ancestorIds(index, item.region.id)) {
      count.set(id, (count.get(id) ?? 0) + 1)
      if (!item.online) inPerson.add(id)
    }
  }

  return new Set(
    regions
      .filter(
        (node) => node.level === 'venue' || (count.get(node.id) === 1 && inPerson.has(node.id)),
      )
      .map((node) => node.slug),
  )
}

/**
 * Where a fresh deep link climbs to (Back, swipe, Escape): the nearest place above that is
 * worth landing on (`passablePlaces`), along the place's real ancestry (`placedPathname`),
 * not the words typed in the address. With nothing known yet it is the structural parent.
 */
export const climbDestination = (pathname: string, { passable, pathOf }: ClimbInputs = {}) =>
  resolveStack(placedPathname(pathname, pathOf))
    .slice(0, -1)
    .reverse()
    .find((entry) => entry.kind !== 'region' || !passable?.has(entry.slug))?.path ?? '/'

/**
 * What Back does: where it lands, and how it gets there — a step back through in-widget history,
 * a climb (a push up the tree), or, for the filters, a replace of the filters' own entry.
 */
export type BackStep = { to: string; how: 'history' | 'climb' | 'replace' }

/** Whether two routes are the same page, with their query parameters in any order. */
export const sameRoute = (a: string, b: string): boolean => {
  const canonical = (route: string) => {
    const [path, query = ''] = route.split('?')
    const params = new URLSearchParams(query)

    params.sort()

    return `${path}?${params}`
  }

  return canonical(a) === canonical(b)
}

/**
 * What Back does from this location, or `undefined` at the root, which has nothing to go back
 * to. With in-widget history it steps back to the entry the push stamped as `from`. Otherwise
 * (a fresh deep link, or an entry stamped before `from` existed) it climbs, so it can never
 * pop the host page's history — except from the view the host opened the widget on, which is the
 * root there: a climb would lead out of the place the host chose. Back's label and its press both
 * read this one answer.
 */
export const backStep = (
  location: { pathname: string; search?: string; state?: unknown },
  climb?: ClimbInputs,
): BackStep | undefined => {
  const entries = resolveStack(location.pathname)

  if (entries.length === 0) return undefined
  if (entries.at(-1)?.kind === 'filters') {
    // Where closing the filters lands, by X, swipe or Esc alike: the page they sit over, which
    // every tap already narrowed, so closing shows the answers rather than undoing them.

    // A step back says where it lands, query included, and the drawer rewrites the landed entry's
    // query where the answers changed it, so no stale entry is left behind. A fresh link with a
    // query replaces the filters' own entry, so it never takes the host page back.
    const { pathname, search = '' } = location
    const origin = parentOf(pathname) ?? '/'
    const to = withQuery(origin, new URLSearchParams(search))
    const from = atlasDepth(location) > 0 ? stamp(location, 'from') : undefined

    if (from && from.split('?')[0] === origin) return { to, how: 'history' }
    if (search !== '') return { to, how: 'replace' }

    return { to: climbDestination(pathname, climb), how: 'climb' }
  }

  const from = stamp(location, 'from')

  if (atlasDepth(location) > 0 && from) return { to: from, how: 'history' }
  if (location.pathname === climb?.landing) return undefined

  const parent = climbDestination(location.pathname, climb)

  // A search keeps its query when something stacked over it climbs back.
  return {
    to: parent === '/search' ? withQuery(parent, location.search ?? '') : parent,
    how: 'climb',
  }
}

// The class a route shows, or sits on (its Register or Share), by id: a class's own `webPath` and
// its place's path plus its id are two addresses for one class.
const classOf = (route: string): number | undefined =>
  resolveStack(route.split('?')[0])
    .reverse()
    .find((entry): entry is Extract<StackEntry, { kind: 'event' }> => entry.kind === 'event')?.id

/**
 * How this location was reached, for a place whose only class sits at `lone`. Such a place opens
 * that class, so leaving the class must never bounce back into it:
 *
 * - `'climbed'` — a structural climb (Back, swipe or Escape at depth 0) left the class or a place
 *   above it, so the place climbs on, as Back already said it would.
 * - `'back'` — a step back from the class, or from its Register or Share, so the place shows its
 *   own page.
 * - `undefined` — an arrival, a push from a place above included, so the place opens its class.
 */
export const loneClassExit = (
  location: { state?: unknown },
  lone: string,
): 'climbed' | 'back' | undefined => {
  const id = classOf(lone)
  const isLone = (route: string) => id !== undefined && classOf(route) === id
  const climbed = stamp(location, 'climbedFrom')?.split('?')[0]
  const from = stamp(location, 'from')

  if (climbed && (isLone(climbed) || lone.startsWith(`${climbed}/`))) return 'climbed'
  if (from && isLone(from)) return 'back'

  return undefined
}

/** The view whose list a path shows, stepping over a trailing filter drawer. */
const listEntry = (pathname: string) => {
  const entries = resolveStack(pathname)

  return entries.at(-1)?.kind === 'filters' ? entries.at(-2) : entries.at(-1)
}

/**
 * The region a path is about, or `null` off one: `/gb/south-east/london` → `london`.
 *
 * A trailing `filters` is stepped over, so a filter drawer is about the page under it —
 * `/gb/london/filters` → `london`. The page's answers narrow this place, which its query never
 * names (`useEventFilters`).
 */
export const pageRegion = (pathname: string): string | null => {
  const entry = listEntry(pathname)

  return entry?.kind === 'region' ? entry.slug : null
}

/**
 * The place a page's list is narrowed to. A place page's answers narrow that place, and the
 * calendar names its place in its query (`?region=`); any other page lists no place, whatever its
 * query says, so a stray `?region=` cannot cut the map's pins under an uncut list.
 */
export const listScope = (pathname: string, filters: EventFilters): string | null => {
  const entry = listEntry(pathname)

  if (entry?.kind === 'calendar') return filters.region

  return entry?.kind === 'region' && hasActiveFilters(filters) ? entry.slug : null
}
