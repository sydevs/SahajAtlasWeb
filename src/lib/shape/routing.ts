/**
 * Where the widget's route lives in the host page's URL (#154).
 *
 * The widget used to route off the URL fragment (`#!/gb/london`). It now routes off a
 * **query parameter** on the host's own URL:
 *
 * ```
 * https://sahajayoga.nl/classes?atlas=/nl/amsterdam/1204
 * ```
 *
 * **The reason, in one sentence: a fragment is never an indexable URL, and a query
 * string is.** No search engine has ever treated `#x` as a distinct page. The `#!`
 * AJAX-crawling scheme was deprecated in 2015, and dropped in 2018. So under hash
 * routing, every event on every embed was the same URL to a crawler. A query parameter
 * also needs no wildcard rewrite. That is what makes it work identically on WordPress,
 * Wix, Weebly, and Joomla. Testing measured it surviving `replaceState`, two animation
 * frames, 2.5s of runtime boot, and a cold deep-link load, on two live Wix sites.
 *
 * This change also deletes a whole class of bug, instead of adding a mode. The widget
 * no longer has any opinion about the host's `#anchor`. The three-way ours/free/foreign
 * decision, the blank-widget failure of #92, and the two spellings react-router used to
 * normalise between, are all simply gone. The one fragment it still reads is its own old
 * `#!/…` link, once, at boot (`routeFromLegacyFragment`).
 *
 * This module is pure. It never touches `window`, so the whole decision is testable in
 * the node lane. `atlas-history.ts` is the part that touches `history`.
 */
import { WORLD_SEGMENT, safeDecode, safePath } from './path'
import { encodeParamValue, searchWith, searchWithout } from './query'

/**
 * The start of every route link this widget wrote before #154, in both spellings it wrote:
 * `#!/gb/london` at boot, and `#/!/gb/london` once react-router had normalised its basename,
 * after any click. The loader's copy is in `src/loader/literals.ts`, pinned by `literals.test.ts`.
 */
export const LEGACY_FRAGMENT = /^#\/?!(?=\/)/

/**
 * The query parameter the route rides on.
 *
 * **This duplicates `ROUTE_PARAM` from `src/loader/config.ts`, deliberately.** The
 * loader is a separate build entry whose whole point is to stay about 3 KiB. So it must
 * not import from the widget, and the widget must not pull it into a shared chunk.
 * `src/loader/literals.test.ts` pins the two copies together. `src/lib/element.ts` uses
 * the same arrangement for the element name.
 *
 * `atlas` is not a WordPress reserved query var. `embed` **is** one. `map` is
 * disqualified twice over: it is too generic, and the widget already means something
 * else by it.
 */
export const ROUTE_PARAM = 'atlas'

/** How the widget's route reaches the URL. */
export type RouterMode = 'query' | 'path' | 'memory'

export type MountDecision = {
  mode: RouterMode
  /** The route to boot at. */
  path: string
  /**
   * The URL shape actually in effect: what an observer of this page would *find*, as
   * opposed to the `routing` parameter, which is what somebody asked for (#153).
   *
   * The two differ whenever `path` was requested and could not be honoured. That
   * happens with no prefix on the client record, or a page served outside it. In that
   * case this field reads `query`, and `warning` says why. The readiness marker attests
   * this value, and a marker carrying a request, rather than a finding, is worth
   * nothing to the verifier reading it. Memory is a degradation of the query shape, not
   * a third shape. The route is not in the URL at all there, which the marker says
   * through `urlWritable` instead.
   */
  routing: 'query' | 'path'
  /** The resolved path prefix, when `mode === 'path'`. The router composes hrefs from it. */
  prefix?: string
  /** Set when the requested mode could not be honoured, for the caller to report. */
  warning?: string
}

/**
 * Encodes a widget route as a parameter value.
 *
 * This restores `/` and `,` after encoding. Both are explicitly legal in a query value
 * (RFC 3986: `query = *( pchar / "/" / "?" )`), and both appear constantly. Every route
 * is slash-separated, and `?center=4.9,52.3` is a comma pair. Leaving them encoded
 * would turn the one thing that has to stay readable in a shared link,
 * `?atlas=%2Fnl%2Famsterdam%2F1204`, into noise.
 *
 * `?` is deliberately left encoded. It is legal too, but a raw `?` inside the value
 * makes it ambiguous at a glance whether a nested query belongs to the widget or to the
 * host. The two saved characters are not worth that.
 *
 * The encoding itself is `encodeParamValue` (`query.ts`), the one encoder the query editor
 * owns. This function's name carries the route-shaped reasoning above. The implementation is
 * shared.
 */
export const routeToParam = (route: string): string => encodeParamValue(route)

/**
 * Reads a widget route out of a host page's query string.
 *
 * This is guarded by `safePath`, so `?atlas=//evil.example`, `?atlas=javascript:…`, and
 * the TAB/LF/CR variants all yield `undefined`, instead of a route. `webPath` gets the
 * same guard, but this case needs it more: this value arrives on a link somebody
 * clicked.
 *
 * The function never throws. A malformed query string is a page we do not own, and a
 * route is not worth taking the host's scripts down for.
 */
export function routeFromParam(search: string | null | undefined): string | undefined {
  try {
    // `URLSearchParams` has already percent-decoded the value. NFC makes a pasted decomposed
    // slug (`a` + combining diaeresis) the same route as the composed one the region tree has.
    return safePath(new URLSearchParams(search ?? '').get(ROUTE_PARAM)?.normalize('NFC'))
  } catch {
    return undefined
  }
}

/**
 * The route an old `#!/…` link names, or `undefined` for any other fragment.
 *
 * Today's grammar resolves these unchanged (`resolveStack` skips a legacy `/events/` prefix), so
 * there is no translation. Only the path is decoded, as `routeFromPathname` decodes one: a route
 * holds its query still encoded, and the decode comes before the guard (`safeDecode`).
 */
export function routeFromLegacyFragment(hash: string | null | undefined): string | undefined {
  if (!hash || !LEGACY_FRAGMENT.test(hash)) return undefined

  const raw = hash.replace(LEGACY_FRAGMENT, '')
  const [pathPart] = raw.split('?')
  const path = safePath(safeDecode(pathPart))
  const route = `${path}${raw.slice(pathPart.length)}`

  // A bare `#!/` was the root the old widget wrote at boot, never a choice of the visitor's, so
  // the embed's default still applies, as it did then.
  return path && route !== '/' ? route : undefined
}

/**
 * Decides which router to mount, and where to start.
 *
 * **Path mode needs two things, and refuses loudly without either.** It needs a prefix
 * (the script's `base`, via `pageBase`; for a script with none, the client record's
 * deprecated `canonical.embed`, via `mountPrefix`) and a pathname actually under that prefix. Memory outranks both: a route this widget cannot write is
 * a route nobody can link to. Every refusal degrades to query, and names its cause. A
 * routing mode that silently behaves as a different one is how a host concludes their
 * server config is working when nothing is using it.
 */
export function mountDecision(input: {
  /** The requested mode, from the embed's `routing` parameter. */
  routing: 'query' | 'path'
  /** `window.location.search` of the host page. */
  search: string | null | undefined
  /** `window.location.pathname` of the host page. Only read in path mode. */
  pathname?: string
  /** `window.location.hash` of the host page. Only an old `#!/…` link is read from it. */
  hash?: string
  /**
   * The script's `base`, verbatim, checked here with {@link pageBase}. `undefined` means the
   * script named none, and {@link prefix} stands in.
   */
  base?: string
  /**
   * The deprecated record-derived prefix (`mountPrefix` over `canonical.embed`), read only where
   * the script names no `base`. `undefined` means it supplies nothing usable.
   */
  prefix?: string
  /**
   * The home view H (`homeRouteFor`): the page's own address shows it, with nothing
   * appended. Where the home region is not known yet it is the script's `home` alone,
   * and the router adopts the region when the record arrives (`adoptHome`).
   */
  home?: string
  /** Whether the URL can be written at all. `undefined` means nobody probed — assume it can. */
  urlWritable?: boolean
}): MountDecision {
  const { routing, search, pathname, hash, base, prefix: recordPrefix, home, urlWritable } = input

  // ⚠ An old `#!/…` link only fills a URL that names no route of its own. Since #154 the
  // widget keeps the host's fragment while it writes the route, so a fragment beside a
  // current route is the older of the two: the visitor opened the old link, then moved on.
  const legacyRoute = routeFromLegacyFragment(hash)

  // A route already in the page's URL always wins. That visitor deep-linked, or
  // followed a shared link. The home view is only ever an answer to "nobody asked for
  // anything", which is what the bare page says, and a spelled-out home view or `/world` is
  // read back to the route it names (`spellingToRoute`).
  const pageRoute = spellingToRoute(routeFromParam(search) ?? legacyRoute, home).route

  // Every outcome but path mode makes the same decision: boot at the page's route, or
  // the home view, with the route in `?atlas=`. Only `mode`, and whether we owe
  // the host an explanation, vary. Memory is included deliberately. It is a
  // degradation of the query shape, which is why it reports `routing: 'query'`.
  // Saying that once here beats repeating it at each return.
  const queryMode = (mode: 'query' | 'memory', warning?: string): MountDecision => ({
    mode,
    path: pageRoute ?? '/',
    routing: 'query',
    warning,
  })

  // ⚠ Memory outranks everything, path included. A route this widget cannot write is a
  // route nobody can link to. Any URL-backed router over it would fail on the
  // visitor's first click, instead of at boot.
  if (urlWritable === false) return queryMode('memory')

  if (routing !== 'path') return queryMode('query')

  const prefix = base === undefined ? recordPrefix : pageBase(base)

  // A `base` the host sent and we cannot use is named, rather than quietly replaced by the
  // record's prefix: they asked for something specific, so the console says what was wrong with
  // the value rather than that the parameter is missing.
  if (prefix === undefined && base !== undefined) {
    return queryMode(
      'query',
      `routing=path ignored \`base=${base}\`: it is not a plain path such as \`/map\`. ` +
        'The widget is using query routing instead.',
    )
  }

  // No usable `base`, and no usable record mount behind it. Every such case gets the same
  // answer: fall back to query, and say so. A routing mode that silently behaves as a
  // different one is how a host concludes their server config is working when nothing
  // is using it.
  if (prefix === undefined) {
    return queryMode(
      'query',
      'routing=path needs `base=` on the embed script, naming the path of the page the widget ' +
        'is on (for example `base=/map`). The widget is using query routing instead.',
    )
  }

  const fromPath = routeFromPathname(pathname ?? '/', prefix, search)

  // ⚠ This catches the basename miss (#92), instead of handing it to react-router.
  // react-router's `Router` renders `null` on one, silently, which produces a blank
  // widget on somebody's page.
  if (fromPath === undefined) {
    return queryMode(
      'query',
      `routing=path expected this page to be served under "${prefix}", and it is not. ` +
        'The widget is using query routing instead — check that `base=` on the embed script ' +
        'names the page the widget is actually mounted on.',
    )
  }

  // In path mode the pathname is the route, so it always came from the page. The prefix root
  // is the bare page, which reads as the home view when there is one (`spellingToRoute`),
  // and as the world list when there is not.
  const pathRoute = fromPath === '/' && legacyRoute ? legacyRoute : fromPath

  return {
    mode: 'path',
    path: spellingToRoute(pathRoute, home).route ?? '/',
    routing: 'path',
    prefix,
  }
}

/**
 * The home view (H), which the bare page address shows: the script's `home`, else the client
 * record's home region, else none (SahajCloud#1384).
 *
 * The bare page IS this route. Nothing is written to the address to open on it, in either
 * routing mode, and the world list, which would otherwise be the bare page, is spelled
 * {@link WORLD_ROUTE} instead. `/` and `/world` name the world list, so neither can be a home
 * route: a host that sets one gets its home region, as it always has.
 *
 * Path mode knows both parts at mount. Query mode learns the region when the record arrives
 * (`AtlasHistory.adoptHome`).
 */
export function homeRouteFor({
  route,
  region,
}: {
  /** The script's `home` parameter. */
  route?: string
  /** The client record's home region, as its `webPath`. */
  region?: string
}): string | undefined {
  const usable = (value?: string) =>
    value && value !== '/' && splitRoute(value).path !== WORLD_ROUTE ? value : undefined

  return usable(route) ?? usable(region)
}

/** The client record's home region as a route, or `undefined` for none, or one that is not safe. */
export function homeRegionOf(
  client:
    | {
        region?: number | null | { webPath?: string | null }
      }
    | null
    | undefined,
): string | undefined {
  const region = client?.region

  return (region && typeof region === 'object' && safePath(region.webPath)) || undefined
}

/**
 * The world list's own spelling beside an H ({@link homeRouteFor}): `{prefix}/world` in path
 * mode, `?atlas=/world` in query mode. Internally the world list is still the route `/`, so no
 * view knows this word.
 */
export const WORLD_ROUTE = `/${WORLD_SEGMENT}`

const splitRoute = (route: string) => {
  const at = route.indexOf('?')

  return at < 0 ? { path: route, query: '' } : { path: route.slice(0, at), query: route.slice(at) }
}

/** What a URL's spelling of a route names (`spellingToRoute`). */
export type SpelledRoute = { route: string | undefined; alias: boolean }

/**
 * Reads a route as the URL spells it, into the route it names, given the home view H.
 *
 * - No route in the URL, or the root: the bare page, which is H, else the world list.
 * - {@link WORLD_ROUTE}: the world list. Without a home view it is not a spelling the widget
 *   writes, so it reads as the root and `alias` asks the caller to write the bare page back.
 * - H spelled out (`?atlas=/nl`, `{prefix}/nl`): H, with `alias`, so an old link is replaced by
 *   the bare page.
 *
 * `alias` only says the SPELLING is not the canonical one. The caller still compares the
 * canonical URL with the current one before it writes, so a page already canonical is never
 * written. A query on the URL's route is kept, over H's own path. `route` is `undefined` only for
 * a URL that names none where there is no home view, and the caller decides what that means.
 */
export function spellingToRoute(
  spelled: string | undefined,
  home: string | undefined,
): SpelledRoute {
  if (spelled === undefined) return { route: home, alias: false }

  const { path, query } = splitRoute(spelled)
  const homePath = home === undefined ? undefined : splitRoute(home).path

  if (path === '/') {
    return {
      route: query && homePath ? `${homePath}${query}` : (home ?? spelled),
      alias: true,
    }
  }

  if (path === WORLD_ROUTE) return { route: `/${query}`, alias: home === undefined }

  return { route: spelled, alias: homePath !== undefined && path === homePath }
}

/**
 * The script's `base` as a path prefix: the page's own path, with no trailing slash, so a page at
 * the site root is `''`. `undefined` for anything that is not a plain path — a query, a fragment,
 * a dot segment, or the `//host` and backslash shapes `safePath` refuses — which the caller
 * reports rather than guessing at (sydevs/SahajAtlasWeb#667).
 *
 * It is the host's own declaration, so unlike {@link mountPrefix} it names no host to check: the
 * page that carries the script is the page it describes, on any host it is served from — a test
 * copy, a preview, a language folder.
 */
export function pageBase(raw: string | null | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined

  const value = raw.trim()

  if (safePath(value) === undefined || /[?#\\\s]/.test(value)) return undefined

  const segments = value.split('/').slice(1)

  // A trailing slash is the one empty segment allowed: `/map/` is `/map`, and `/` is the root.
  if (segments.slice(0, -1).some((segment) => segment === '')) return undefined
  if (segments.some((segment) => segment === '.' || segment === '..')) return undefined

  return value.replace(/\/+$/, '')
}

/**
 * The path prefix a `path`-routed widget with no `base` lives under, from the client record's
 * `canonical.embed`.
 *
 * ⚠ **Deprecated, and read only for a script that sends no `base`** — every path embed installed
 * before sydevs/SahajAtlasWeb#667. The record is a single page on a single host, so it cannot
 * serve a language folder, a test copy or a second page; the widget warns such a host to send
 * `base`, and this goes once they have.
 *
 * `canonical.embed` is a **mount key**: a host joined to a pathname, as `splitMountKey`
 * records it on the SahajCloud side (`wemeditate.com/map`). Both halves matter here:
 *
 * - the **path** becomes the prefix, and
 * - the **host** must match the page this widget is running on, or the function
 *   refuses.
 *
 * ⚠ **Matching the host is not optional, though an earlier draft of this comment said
 * it was** ("being on the wrong host is a canonical-ownership question"). It is a
 * routing question instead. The prefix is the only thing confining path mode to a
 * subtree, and a client may nominate one embed while running others elsewhere. Without
 * the check, a record naming `wemeditate.com/map` would happily root a widget on a
 * different host's `/account/settings`, and rewrite that URL on the first click.
 *
 * This returns `''` for a root mount, and `undefined` when there is nothing usable. The
 * caller must treat that as "cannot honour path routing", not as "mount at the root".
 * Those are different, and conflating them is the sharp edge. `routeFromPathname`
 * short-circuits its segment-boundary check when the prefix is empty, so a `''`
 * reached by accident disables the #92 basename-miss guard entirely — the stated
 * reason this check is ours rather than `Router`'s `basename`. So a root mount has to
 * be spelled with a trailing slash (`sahajayoga.nl/`), exactly as `splitMountKey`
 * writes it. A bare host, a typo, or anything else slashless is refused, instead of
 * silently claiming the whole origin.
 */
export function mountPrefix(
  embed: string | null | undefined,
  currentHost: string | null | undefined,
): string | undefined {
  if (typeof embed !== 'string' || embed.trim() === '') return undefined

  const trimmed = embed.trim()

  // This tolerates a scheme even though the stored form has none. An operator pasting
  // a full URL into the picker is the obvious mistake, and refusing it would be a
  // silent fallback to query.
  //
  // ⚠ **The `//` is required, and making it optional broke a real case.** A mount key
  // keeps the port (`splitMountKey` records `url.host`), so `localhost:5173/pathmode`
  // has a colon before its first slash. An optional `//` would then parse
  // `localhost:` as the scheme, leaving host `5173`, which matches nothing. A browser
  // test found this after a review suggested loosening it to refuse `javascript:`.
  // That concern is already covered: a schemeless `javascript:alert(1)` has no slash,
  // and the slashless rule below refuses it.
  const withoutScheme = trimmed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
  const slash = withoutScheme.indexOf('/')

  // No slash at all is not a root mount. It is a malformed key. `splitMountKey` always
  // writes at least the `/` of the pathname, so a value without one did not come from
  // a reported embed.
  if (slash === -1) return undefined

  const host = withoutScheme.slice(0, slash)
  const rawPath = withoutScheme.slice(slash)

  // The record names the page the widget is mounted on. If that is not this page's
  // host, path routing is not ours to do here, whatever the CMS says about ownership.
  if (!currentHost || host.toLowerCase() !== currentHost.toLowerCase()) return undefined

  // ⚠ `pageBase` is the guard as well as the strip, and in that order: `host//` would
  // otherwise normalise to the `''` root mount without ever meeting it. `//evil.com` is
  // the input shape that guard exists for.
  return pageBase(rawPath)
}

export function routeFromPathname(
  rawPathname: string,
  rawPrefix: string,
  search?: string | null,
): string | undefined {
  // A pathname holds a non-ASCII slug percent-encoded, while `webPath` and query mode's route
  // both hold it raw (`atlas-url-contract.json`, version 2). Decoding is what makes one route
  // spelling out of the two URL shapes, and the prefix arrives in either spelling too.
  const pathname = safeDecode(rawPathname)
  const prefix = safeDecode(rawPrefix)

  if (prefix !== '' && !pathname.startsWith(prefix)) return undefined

  // A prefix must match on a segment boundary: `/mapped` is not inside `/map`.
  const rest = pathname.slice(prefix.length)

  if (prefix !== '' && rest !== '' && !rest.startsWith('/')) return undefined

  const route = rest === '' ? '/' : rest

  if (safePath(route) === undefined) return undefined

  const query = queryFromParam(search)

  return query === undefined ? route : `${route}?${query}`
}

/**
 * The widget's transient state in `path` routing: the route's query, read out of
 * `?atlas=`.
 *
 * **One parameter serves both modes, and this is the second version of it.** The first
 * version put the widget's state on the host's real query string, governed by an
 * allowlist of the twelve names the widget owns. Both ways of getting that list wrong
 * were silent. A missing name dropped a filter on every navigation. A surplus one
 * stole a parameter from the host. That version also forced a host-facing promise
 * enumerating twelve names this widget takes over on their pages.
 *
 * So path mode now carries its state the same way query mode always has: in `?atlas=`.
 * The rule is one sentence: **`?atlas=` carries whatever the path does not.** In query
 * mode the path carries nothing, so the parameter holds the whole route. In path mode
 * the pathname holds the route's path, so the parameter holds only its query. One name
 * is claimed on a host's URL either way, with one encoder, and one collision to
 * document.
 *
 * This costs nothing where it matters. The URLs that must stay indexable and
 * shareable — a region, a venue, an event — carry no query at all. Every `webPath` in
 * `atlas-url-contract.json` is path-only. Filters and a sort order are a reading
 * position, and `?atlas=center=4.9,52.3` is no worse a thing to look at than the
 * packed form query mode has always shown.
 */
function queryFromParam(search: string | null | undefined): string | undefined {
  try {
    const value = new URLSearchParams(search ?? '').get(ROUTE_PARAM)

    // A leading `/` means this is a query-mode route inside a path-mode URL: someone's
    // stale link, or a host who switched modes. This refuses it, instead of reading a
    // path as a query string.
    return value === null || value === '' || value.startsWith('/') ? undefined : value
  } catch {
    return undefined
  }
}

/**
 * The absolute URL for a widget route under `prefix`: path mode's counterpart to
 * {@link hrefFor}.
 *
 * This gives the same three guarantees as the query form. The URL is absolute, so
 * middle-click and "copy link" work, and a `<base href>` cannot redirect it. The
 * host's other parameters stay untouched. Ours is replaced, not appended. The only
 * difference is that the route's path goes in the pathname, leaving `?atlas=` to
 * carry its query — see {@link queryFromParam}.
 */
export function pathHrefFor(href: string, route: string, prefix: string, home?: string): string {
  try {
    const url = new URL(href)
    const [routePath, routeSearch = ''] = route.split('?')
    // Here `?atlas=` holds only the query, so any route on H's path is the bare page whatever
    // query it carries — unlike `hrefFor`, where a filter on H is written out.
    const bare = route === home || routePath === home || (routePath === '/' && !home)
    const path = bare ? '/' : routePath === '/' ? WORLD_ROUTE : routePath

    // ⚠ A bare page keeps the mount's own trailing slash: the host serves `/locatelessons/` and
    // `/locatelessons` as the one page, and the address the visitor is on is the one to leave.
    if (path === '/' && prefix !== '') {
      if (url.pathname !== prefix && url.pathname !== `${prefix}/`) url.pathname = prefix
    } else {
      url.pathname = `${prefix}${path}`
    }

    // ⚠ This confines the result, because `safePath` does not do that on its own. It
    // only inspects the first two characters, so a CMS-authored `webPath` of
    // `/../../wp-admin` reads as "site-relative" under its rules. The URL parser then
    // resolves the dot segments, and walks the href straight out of the mount subtree
    // onto an unrelated page of the host's own site. This is not an origin escape
    // (the `pathname` setter cannot change the host). But it is an href that leaves
    // the widget, and a `pushState` that renames the visitor's page. `''` is the
    // refusal both this function and `isSafeHref` already agree on.
    if (prefix !== '' && url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`))
      return ''

    // This writes exactly one parameter, exactly as query mode does. Every other name
    // on the host's URL is none of our business in either mode now, and `query.ts`
    // makes that literally true, not just approximately. It edits our pair and
    // rejoins the rest verbatim.
    url.search =
      routeSearch === ''
        ? searchWithout(url.search, ROUTE_PARAM)
        : searchWith(url.search, ROUTE_PARAM, routeSearch)

    return url.toString()
  } catch {
    return ''
  }
}

/** The route query names an app's link may spell plainly on the standalone `/search` page. */
const APP_SEARCH_PARAMS = ['center', 'bbox', 'q', 'cc'] as const

/**
 * The standalone page's address for an app's search link, with its plain `center`, `bbox`, `q` and
 * `cc` moved into `?atlas=`; `undefined` when there is nothing to move.
 *
 * Path mode reads a route's query only from `?atlas=`, but an app's link is a stable contract
 * (`docs/embedding.md` § "In a mobile app"), and the legacy class finder's old links redirect here
 * with their query unchanged. A link that already has `?atlas=` is the page's own, and is left
 * alone.
 */
export function liftAppSearch(href: string): string | undefined {
  try {
    const url = new URL(href)
    const params = url.searchParams

    if (url.pathname !== '/search' || params.has(ROUTE_PARAM)) return undefined

    const lifted = APP_SEARCH_PARAMS.flatMap((name) => {
      const value = params.get(name)

      return value === null ? [] : [`${name}=${encodeParamValue(value)}`]
    })

    if (lifted.length === 0) return undefined

    url.search = searchWithout(url.search, ...APP_SEARCH_PARAMS)

    return pathHrefFor(url.toString(), `/search?${lifted.join('&')}`, '') || undefined
  } catch {
    return undefined
  }
}

/**
 * The absolute URL for a widget route on the host's own page.
 *
 * **This URL is absolute, not relative, and that choice is load-bearing three times
 * over.** It is what makes an in-widget `<Link>` a real, shareable URL. Bugs #92 and
 * #142 both deferred the middle-click case, where an href resolved against the host
 * origin and opened a 404. This also closes a protocol-relative hole: a host served
 * at a doubled path has `location.pathname === '//classes'`, and a relative href
 * would then read as `//classes?atlas=…`, which is cross-origin. And a host page's
 * `<base href>` cannot redirect it, for the same reason react-router's own hash
 * history special-cases this.
 *
 * **The host's other parameters survive, and ours is replaced instead of appended.**
 * WordPress's default permalink is `/?p=123`, which is precisely this feature's
 * audience. Dropping the host's query would break the link on exactly the sites this
 * exists for.
 *
 * **The bare page is one route**: H ({@link homeRouteFor}), or the world list where there is no
 * H. Writing either leaves the parameter off, so "no parameter" never means two things.
 */
export function hrefFor(href: string, route: string, home?: string): string {
  try {
    const url = new URL(href)
    // The parameter holds the whole route here, so a filter on H is written out rather than
    // folded into the bare page, and `/world` keeps a query of its own (`/?days=2`).
    const bare = route === home || (route === '/' && !home)
    const world = home && (route === '/' || route.startsWith('/?'))

    // ⚠ This must answer a URL even where the route it writes is already the one on
    // screen, which is the commonest case in the app: it feeds `createHref` for every
    // `<Link>`, so an empty answer there would blank the href of every self-link on
    // the page. Pinned in `routing.test.ts`.
    url.search = bare
      ? searchWithout(url.search, ROUTE_PARAM)
      : searchWith(url.search, ROUTE_PARAM, world ? `${WORLD_ROUTE}${route.slice(1)}` : route)

    return url.toString()
  } catch {
    // A page whose URL will not parse cannot be linked into. The caller renders inert
    // content instead of an href. `isSafeHref` already produces the same degradation.
    return ''
  }
}
