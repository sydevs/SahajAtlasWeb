/**
 * Route helpers for the hierarchical URL scheme. Canonical paths are computed by
 * the backend now — `webPath` on regions/events and in the geojson feed — so the
 * widget no longer builds them from breadcrumb slugs. It only resolves an incoming
 * pathname to a region/event (terminal segment) and derives a parent path for
 * back-navigation.
 */
import type { BBox } from 'geojson'
import type { CalendarViewName } from './calendar-view'

import { WEEK_SEGMENT, isFullWidthCalendarView } from './calendar-view'
import { type EventFilters, filtersFromParams, filtersToParams } from './filters'

// ⚠ All three parsers must compose: this one, We Meditate's `canonicalAtlasRoute` and SahajCloud's
// `parseAtlasRoute`. Where one does not, an NFD address resolves in some and not the others, and a
// page's SEO canonical then names a different document than the page. SahajCloud's half is
// sydevs/SahajCloud#1274's; until it lands, an NFD address resolves here and 404s there.

/**
 * Decodes a pathname — or a single segment — to the raw Unicode a `webPath` carries, segment by
 * segment, and composes it to NFC. A slug keeps its native letters (`софия`, `universität-trier`)
 * and the address bar hands them over percent-encoded, so every comparison against the region
 * tree's raw `webPath` decodes first; NFC because the same letter has two spellings (`ä` as one
 * code point, or `a` plus a combining mark). A segment whose decoded form would change the path's
 * structure or meaning (`%2F`, `%5C`, `%3F`, `%23`, `%25`, control characters) stays encoded, and
 * a malformed escape is left as it came — so `/a%2Fb` is one segment to every caller, not two.
 *
 * ⚠ Decode BEFORE `safePath`, never after: a route has to meet that guard as what it decodes to.
 */
export const safeDecode = (pathname: string): string =>
  pathname
    .split('/')
    .map((segment) => {
      try {
        const decoded = decodeURIComponent(segment).normalize('NFC')

        return /[/\\?#%\u0000-\u001f\u007f]/.test(decoded) ? segment : decoded
      } catch {
        // No guard here: composing cannot introduce one of those characters. Widen the
        // class to something NFC can produce and this branch needs the test too.
        return segment.normalize('NFC')
      }
    })
    .join('/')

/**
 * The parent of a nested path — drops the last segment. Returns `undefined` for a
 * single-segment (top-level) path. Works for both a region path (to its parent
 * region) and an event path (to its region page, dropping the numeric id).
 */
export const parentOf = (path: string): string | undefined => {
  const segments = path.split('/').filter(Boolean)

  return segments.length > 1 ? `/${segments.slice(0, -1).join('/')}` : undefined
}

/**
 * Nests a child (an event id, or a slug) under a parent route. This is the inverse of
 * `parentOf`: `childRoute('/india/pune', 507)` returns `/india/pune/507`. Region
 * events use this, so navigating to an event keeps the region ancestry in the URL (an
 * event's own `webPath` is flat, and often null), rather than composing the path
 * inline. Under the root it writes `/507`, never the protocol-relative `//507`.
 */
export const childRoute = (parentPath: string, child: string | number): string =>
  `${parentPath === '/' ? '' : parentPath}/${child}`

/**
 * A `webPath` is a same-origin route only when it is site-relative: a leading `/` that is not
 * protocol-relative (`//host`). `javascript:`, `https:` and `//evil` yield `undefined`, so a
 * hostile or misconfigured CMS `webPath` never reaches an `<a href>` — and #154 made those hrefs
 * absolute host-origin URLs, so a raw one reaching one is a real off-origin link.
 *
 * `/\evil.com` goes with `//evil.com` because browsers normalise a leading backslash to a slash,
 * and TAB, LF and CR go too because the WHATWG URL parser **strips** them before parsing, so
 * `/<TAB>/evil.com` is read as `//evil.com`. Each walks straight through a check that looks only
 * at the character after the leading slash.
 */
export const safePath = (path: string | null | undefined): string | undefined =>
  path && path.startsWith('/') && !/^[/\\\t\n\r]/.test(path.slice(1)) ? path : undefined

/**
 * True when `pathname` already is the canonical `target`, ignoring percent
 * encoding. The address bar stores non-ASCII slugs encoded (`/li%C3%A8ge`), while
 * `webPath` is decoded (`/liège`), so a raw `!==` check would loop the canonicalize
 * redirect forever on accented slugs.
 */
export const isCanonicalPath = (pathname: string, target: string): boolean =>
  safeDecode(pathname) === safeDecode(target)

/**
 * The distance-ranked search route, optionally centred on a point. This owns the
 * `?center=lng,lat` wire format together with `parseCenter` below (its inverse) and
 * the filter serializers, so producers never hand-roll it.
 */
export const searchPath = (center?: [number, number]): string =>
  center ? `/search?center=${center[0]},${center[1]}` : '/search'

/**
 * Decodes a `?center=lng,lat` value to `[longitude, latitude]`, or `undefined` when it is absent,
 * or not two finite numbers IN RANGE. The inverse of `searchPath`'s encoding, kept beside it:
 * SearchView and its story both read it, and a third private copy is how the two would silently
 * disagree.
 *
 * The range check matters as much as the finite one: Mapbox's `LngLat` throws outside plus or
 * minus 90 latitude, and this value reaches `flyTo` straight from the URL — so `?center=0,1000`
 * would take the whole widget down to the error boundary inside somebody else's page.
 */
export const parseCenter = (value: string | null): [number, number] | undefined => {
  if (!value) return undefined
  const [longitude, latitude] = value.split(',').map(Number)

  return Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
    ? [longitude, latitude]
    : undefined
}

/**
 * A `?bbox=w,s,e,n` param, validated to four finite numbers — a malformed or truncated hand-typed
 * value resolves to `undefined`, so framing falls back to the centre rather than feeding NaNs into
 * Mapbox's fitBounds.
 */
export const parseBounds = (value: string | null): [number, number, number, number] | undefined => {
  if (!value) return undefined
  const nums = value.split(',').map(Number)

  return nums.length === 4 && nums.every(Number.isFinite)
    ? (nums as [number, number, number, number])
    : undefined
}

/**
 * The part of a search URL that decides WHAT the results query asks for — everything except `?q`.
 *
 * A list of matching classes resets its error boundary on this (`MatchingClasses`, issue #89). It cannot key on the pathname, which
 * the drawer boundary already uses: every re-search and filter change moves only the query string,
 * so without a reset a single failure would pin its error over every later attempt, turning a
 * transient failure into a permanent dead end. `?q` is dropped because nothing downstream reads
 * it — it pre-fills the field's text and suppresses the IP prompt, so a change to it alone ("find
 * my location" naming the place it found) must not retry a failing query.
 */
export const listResetKey = (params: URLSearchParams): string => {
  const rest = new URLSearchParams(params)

  rest.delete('q')
  rest.sort()

  return rest.toString()
}

/**
 * The searched country's ISO alpha-2 code (`?cc=IS`), written by the geocoder field
 * and the accepted IP suggestion, and read by `useCountrySite` to offer that
 * country's own website when it lists no programs (issue #82). This is named here,
 * beside `searchPath`, so the writers and the reader cannot drift on the parameter.
 *
 * This is part of the *searched location*, not preserved state: `preserveSearchState`
 * below rebuilds from an empty base, so a new search replaces it, and a previous
 * country never leaks into the next search.
 */
export const SEARCH_COUNTRY_PARAM = 'cc'

/**
 * The URL-only state that survives a new place search: the applied filters, which are
 * presentation rather than location. Re-encoding through the filter codec from an EMPTY base drops
 * the searched location (`q`/`center`/`bbox`/`cc`) by construction, and the caller sets the new
 * one — which keeps the previous country's `?cc` out of the next search, where it would offer the
 * wrong country's website. A filter edit runs the other direction and merges onto the current
 * params (`filtersToParams(…, prev)`), so it preserves the searched country. The region filter
 * (`?region=gb`) is a Where too and goes with the old place: kept, a search for Prague after
 * choosing the United Kingdom would look for Prague inside it and find nothing.
 */
export const preserveSearchState = (params: URLSearchParams): URLSearchParams =>
  filtersToParams({ ...filtersFromParams(params), region: null })

/** A searched place, in the terms the URL records it. */
export type PlaceSearch = {
  /** The field's text — a resolved place name. Omitted where there is nothing honest to show. */
  q?: string
  center: [number, number]
  /** The area to frame. Without one, framing falls back to a pinpoint zoom on the centre. */
  bbox?: BBox
  /** ISO alpha-2, for the country-site offer and the foreign-distance rule. */
  countryCode?: string
}

/**
 * The distance-ranked search route for a place, carrying the current filters across.
 *
 * This is one builder for the three things that can name a searched place — picking
 * one from the geocoder, accepting the IP suggestion, and pressing "find my
 * location" — because each of them previously hand-rolled the same four params, and
 * each was one forgotten `preserveSearchState` away from silently clearing
 * somebody's filters.
 */
export const placeSearchPath = (params: URLSearchParams, place: PlaceSearch): string => {
  const next = preserveSearchState(params)

  if (place.q) next.set('q', place.q)
  next.set('center', `${place.center[0]},${place.center[1]}`)
  if (place.bbox) next.set('bbox', place.bbox.toString())
  if (place.countryCode) next.set(SEARCH_COUNTRY_PARAM, place.countryCode)

  return `/search?${next.toString()}`
}

/** A route with a query appended, and no `?` when the query is empty. */
export const withQuery = (pathname: string, params: URLSearchParams | string): string => {
  const query = params.toString().replace(/^\?/, '')

  return query ? `${pathname}?${query}` : pathname
}

/**
 * The searched place as a short name — the leading part of `?q`, so "Prague, Czechia" reads
 * "Prague" — or `''` when nothing was searched. A whole address is noise in a one-line label.
 */
export const searchedPlaceName = (q: string | null): string => (q ?? '').split(',')[0].trim()

/**
 * The calendar route, optionally pre-scoped to a region (`?region=<slug>`) — owns the
 * wire format together with the region filter codec, so producers (the RegionView
 * entry button) never hand-roll it.
 */
export const calendarPath = (regionSlug?: string): string =>
  regionSlug ? `/calendar?region=${encodeURIComponent(regionSlug)}` : '/calendar'

/** The calendar of what a filtered list shows: its filters, the region among them. */
export const filteredCalendarPath = (filters: EventFilters): string =>
  withQuery('/calendar', filtersToParams(filters))

/** What an incoming pathname resolves to, keyed off its terminal segment. */
export type ResolvedPath = { kind: 'region'; slug: string } | { kind: 'event'; id: number } | null

/**
 * Resolves a pathname by its **terminal segment only**: an all-digits tail is an event id, any
 * other tail a (globally unique) region slug. Depth-independent, so every nested shape and the
 * legacy flat URLs resolve identically, and null for the root, which the caller reads as the home
 * view.
 *
 * Unlike `resolveStack`, it has no `RESERVED_SLUGS` carve-out — `resolvePath('/search')` resolves
 * to a non-existent region slug `'search'`, not the search view. That is fine only because every
 * caller passes an already-derived entity path, never a bare top-level route: do not reuse this on
 * a raw pathname that might be `/search`, `/register` or `/share` without adding the same guard.
 */
export const resolvePath = (pathname: string): ResolvedPath => {
  const segments = pathname.split('/').filter(Boolean)
  const terminal = segments.at(-1)

  if (!terminal) return null

  const decoded = safeDecode(terminal)

  if (/^\d+$/.test(decoded)) return { kind: 'event', id: Number(decoded) }

  return { kind: 'region', slug: decoded }
}

/** The world list's spelling beside a home view, a segment no region can take. */
export const WORLD_SEGMENT = 'world'

/**
 * Words that are never a region slug, so a CMS region slug can never silently shadow a routed
 * view. `search`/`calendar`/`filters`/`register`/`online`/`add`/`correct` are our own views;
 * `week` is the calendar's second view, a segment under `/calendar` alone; `share` was a view and
 * stays so an old share link opens its class, not a region called "share"; `preview` is the
 * live-preview boot route, kept for `user-submissions` alone since every other document previews
 * at its own page (issue #40, `config/live-preview/protocol.ts`); `world` is the world list's
 * spelling beside a home view (`WORLD_ROUTE`, `routing.ts`); `events`/`areas`/`regions`/`venues`
 * are legacy URL prefixes. None of them resolves a drawer. Lowercase, matched case-insensitively.
 */
export const RESERVED_SLUGS = new Set([
  'search',
  'calendar',
  WEEK_SEGMENT,
  'filters',
  'register',
  'share',
  'online',
  'add',
  'correct',
  'preview',
  'events',
  'areas',
  'regions',
  'venues',
  WORLD_SEGMENT,
])

/** One open drawer, derived from a path prefix. The DrawerStack renders one per entry. */
export type StackEntry =
  | { kind: 'search'; path: string }
  | { kind: 'calendar'; path: string; view: CalendarViewName }
  | { kind: 'filters'; path: string }
  | { kind: 'region'; slug: string; path: string }
  | { kind: 'event'; id: number; path: string }
  | { kind: 'register'; eventPath: string; path: string }
  | { kind: 'online'; regionSlug: string; path: string }
  | { kind: 'add'; regionSlug: string | null; path: string }
  | { kind: 'correct'; eventPath: string; path: string }

/** The two routes of the add-a-class flow (#147): a new listing, and a correction to one. */
export type SubmitEntry = Extract<StackEntry, { kind: 'add' | 'correct' }>

export const isSubmitEntry = (entry: StackEntry | null | undefined): entry is SubmitEntry =>
  entry?.kind === 'add' || entry?.kind === 'correct'

/** The flow's title, which its panel, its listing and the drawer chrome all show. */
export const submitTitleKey = (kind: SubmitEntry['kind']) =>
  kind === 'correct' ? 'correction.chrome.title' : 'submit.chrome.title_add'

/**
 * The panel's own heading, which on a correction's first screen is that screen's question, so
 * the six answers fit without a heading of their own above them. `step` is the open session's,
 * or null where none is open.
 */
export const submitPanelTitleKey = (kind: SubmitEntry['kind'], step: string | null) =>
  kind === 'correct' && step === 'fix' ? 'correction.fix.title' : submitTitleKey(kind)

/**
 * Where "add a class" opens: under a region, so the address search starts near it, or at the
 * root with no place in context.
 */
export const addClassPath = (regionPath = '/'): string => childRoute(regionPath, 'add')

/** Where "suggest a correction" opens, over the class it corrects. */
export const correctionPath = (eventPath: string): string => childRoute(eventPath, 'correct')

/**
 * The full ancestor chain for a pathname — one entry per meaningful segment, in
 * order — so the drawer stack is a pure function of the URL. `/india/pune/507`
 * resolves to [region india, region pune, event 507]. `/…/507/register` appends a
 * register entry over that event. Each entry's `path` is the site-relative route to
 * it (encoded as in the address bar). Region slugs are decoded for querying. Legacy
 * prefixes (`events`, `areas`, and similar) resolve no drawer, so `/events/507` is
 * just the event — matching resolvePath's terminal rule, but for every ancestor.
 * CountriesView is always the implicit base, so `/` yields an empty chain.
 */
export const resolveStack = (pathname: string): StackEntry[] => {
  const segments = pathname.split('/').filter(Boolean)
  const entries: StackEntry[] = []

  segments.forEach((segment, i) => {
    const path = `/${segments.slice(0, i + 1).join('/')}`
    const parentPath = i === 0 ? '/' : `/${segments.slice(0, i).join('/')}`
    // `toLowerCase` must see letters, not `%D1%81`.
    const decoded = safeDecode(segment)
    const word = decoded.toLowerCase()

    if (word === 'search') entries.push({ kind: 'search', path })
    else if (word === 'calendar') entries.push({ kind: 'calendar', path, view: 'month' })
    else if (word === WEEK_SEGMENT) {
      // The Week is the calendar's own second route, not a drawer over it, so it moves the
      // calendar entry rather than adding one. Anywhere else the word names nothing.
      const calendar = entries.at(-1)

      if (calendar?.kind === 'calendar') {
        calendar.view = 'week'
        calendar.path = path
      }

      return
    } else if (word === 'filters') entries.push({ kind: 'filters', path })
    else if (word === 'register') entries.push({ kind: 'register', eventPath: parentPath, path })
    else if (word === 'online')
      entries.push({ kind: 'online', regionSlug: safeDecode(segments[i - 1] ?? ''), path })
    else if (word === 'add') {
      // The place in context is the region the flow opened over, if it opened over one.
      const parent = entries.at(-1)

      entries.push({
        kind: 'add',
        regionSlug: parent?.kind === 'region' ? parent.slug : null,
        path,
      })
    } else if (word === 'correct') entries.push({ kind: 'correct', eventPath: parentPath, path })
    else if (RESERVED_SLUGS.has(word))
      return // legacy prefix (events/areas/…) — no drawer
    else if (/^\d+$/.test(decoded)) entries.push({ kind: 'event', id: Number(decoded), path })
    else entries.push({ kind: 'region', slug: decoded, path })
  })

  return entries
}

/**
 * A place's address as the region tree gives it, by slug (`webPath`, already `safePath`-checked).
 * The slug is the decoded one a `StackEntry` carries, never a percent-encoded segment.
 */
export type PlacePathOf = (slug: string) => string | undefined

/** Each place's own address, by slug, from the region tree. Undefined until the tree is cached. */
export const placePathsOf = (
  regions: readonly { slug: string; webPath?: string | null }[] | undefined,
): PlacePathOf | undefined => {
  if (!regions) return undefined

  const paths = new Map(regions.map((node) => [safeDecode(node.slug), safePath(node.webPath)]))

  // Only the key side decodes. Decoding the lookup too would decode twice, and
  // `/bg/%25D1%2581…` — a slug spelling the literal `%D1%81…` — would resolve to софия.
  return (slug) => paths.get(slug)
}

/** The deepest place in a stack: the one the page actually shows, or holds the class it shows. */
export const placeInStack = (
  entries: readonly StackEntry[],
): Extract<StackEntry, { kind: 'region' }> | undefined =>
  [...entries]
    .reverse()
    .find((entry): entry is Extract<StackEntry, { kind: 'region' }> => entry.kind === 'region')

/**
 * The pathname with its deepest place's address swapped for the one the region tree gives it.
 * A place resolves by its last slug alone (`resolvePath`), so a typed or old address such as
 * `/united-kingdom/south-east/london` still opens London, whose country is `gb`. Read straight
 * from the URL, the panels behind it would be `/united-kingdom/south-east` and `/united-kingdom`,
 * and the climb would end on "We couldn't find that place". The address bar is left as typed;
 * only the ancestry behind the page follows the data.
 */
export const placedPathname = (pathname: string, pathOf?: PlacePathOf): string => {
  const place = placeInStack(resolveStack(pathname))
  const real = place && pathOf?.(place.slug)

  return real && !isCanonicalPath(place.path, real)
    ? `${real}${pathname.slice(place.path.length)}`
    : pathname
}

/**
 * The nearest region in a dead URL's ancestry that still exists — where to send someone whose link
 * 404'd (issue #89). It drops the LAST entry before walking, because that entry *is* what failed,
 * then takes the first ancestor whose slug the caller's set holds: one rule steps over the
 * `register`/`share` segment, a dead event id and a renamed venue slug alike.
 *
 * Deliberately NOT `parentOf`: the parent of `<event>/register` is the event path, which 404s
 * identically, so it would offer a second dead link as the escape from the first. It returns the
 * ancestor's SLUG, which the caller resolves to a canonical `webPath` — the prefix may be a legacy
 * chain. Total: an unparseable path yields `undefined` rather than throwing in the error fallback.
 */
export const nearestKnownRegion = (pathname: string, known: Set<string>): string | undefined => {
  try {
    const ancestors = resolveStack(pathname).slice(0, -1)

    for (let i = ancestors.length - 1; i >= 0; i -= 1) {
      const entry = ancestors[i]

      if (entry?.kind === 'region' && known.has(entry.slug)) return entry.slug
    }

    return undefined
  } catch {
    return undefined
  }
}

/**
 * Whether the stack ends in a filter overlay, rather than a stacked view.
 *
 * A trailing `filters` over a `calendar` is not a nested drawer: DrawerStack renders
 * it as a separate modal drawer OVER the still-mounted calendar, so the base drawer
 * is still the calendar. The inline column, which has no sheet, keeps the plain replace-stack
 * behaviour, where the trailing entry IS the view — hence the flag, which DrawerStack and the
 * fallback chrome pass as whether a sheet holds the view (`sheeted`).
 *
 * This is the one definition of the rule. It was briefly two — this predicate and an
 * inline copy in DrawerStack — and they had already drifted on the `hasMap` gate.
 */
export const isFilterOverlay = (entries: StackEntry[], hasMap = true): boolean =>
  hasMap && entries.at(-1)?.kind === 'filters' && entries.at(-2)?.kind === 'calendar'

/**
 * Whether the stack ends in the add-a-class flow (#147) over a sheet. Like the filter overlay, the
 * flow opens as a panel of its own over the page it was opened on, which the base sheet keeps
 * showing. The inline column has no sheet, and there the flow is its view.
 */
export const isSubmitOverlay = (entries: StackEntry[], sheeted = true): boolean =>
  sheeted && isSubmitEntry(entries.at(-1))

/**
 * Whether the calendar on top fills the widget rather than the 384px panel: its Month, above the
 * wide crossing (#331). Its Week is one column and keeps the panel. The drawer's size, the boot
 * panel standing in for it, and the calendar's own header row all read this.
 *
 * It takes the entry, not a kind and a view, so a full-width Week cannot be asked for. The rule
 * is `isFullWidthCalendarView`'s; this adds the gate that the calendar is the view on top.
 */
export const isCalendarFullWidth = (top: StackEntry | null | undefined, isWide: boolean): boolean =>
  top?.kind === 'calendar' && isFullWidthCalendarView(isWide, top.view)

/**
 * Which view an entry shows, as an identity rather than an address: its path, except where two
 * routes are one view. The calendar's Month and Week are that case — one drawer the visitor
 * switches inside, on two routes since #576. Keyed apart, each switch would read as a view change:
 * a cross-fade, and `useFrameOnTop` re-framing the camera, as `filters` is already carved out for.
 */
const viewIdentity = (entry: StackEntry | null | undefined): string | undefined =>
  entry?.kind === 'calendar' ? '/calendar' : entry?.path

/**
 * The entry the BASE drawer is showing — the stack's last entry, unless that is a
 * filter overlay or the add-a-class flow's panel.
 *
 * Used by `DrawerChrome`, which would otherwise title the base drawer "Filters"
 * whenever the calendar fails underneath an open overlay (issue #89).
 *
 * `hasMap` must be threaded through, not defaulted at the call site: the map-less
 * build does not render an overlay at all, so at `/calendar/filters` the trailing
 * entry IS the view, and peeling it would title the Filters drawer "Calendar".
 */
export const baseStackEntry = (entries: StackEntry[], hasMap = true): StackEntry | undefined =>
  isFilterOverlay(entries, hasMap) || isSubmitOverlay(entries, hasMap)
    ? entries.at(-2)
    : entries.at(-1)

/**
 * Which view the base drawer is showing, as a stable identity: DrawerStack's `AnimatePresence` key.
 *
 * **The camera belongs to the view on top, and only that one**, which is what `useFrameOnTop`
 * compares against this. DrawerStack keeps an outgoing view mounted for its 150ms exit, so framing
 * that view derives from the url re-runs against a route it no longer owns: leaving `/search` for
 * an event, SearchView read its `?center`/`?bbox` as absent and reset the camera to the world.
 *
 * ⚠ **Not `location.pathname`.** At `/calendar/filters` the trailing entry is peeled into a modal
 * overlay, so the base drawer is still the calendar and the key is `/calendar`; a pathname
 * comparison would mute the calendar's framing. `baseStackEntry` keeps that carve-out one rule.
 */
export const topViewKey = (pathname: string, hasMap = true): string =>
  viewIdentity(baseStackEntry(resolveStack(pathname), hasMap)) ?? '/'
