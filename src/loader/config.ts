/**
 * The widget's one configuration surface: the query string on the loader's own `<script src>`
 * (#149). **Not HTML attributes**, which a platform rewrite does not survive — WordPress runs
 * `wp_kses` over saved content for anyone below Administrator, stripping unknown attributes and
 * `<script>` outright, and Wix's Custom Element would need a second, editor-driven path. A
 * sanitizer can then only destroy the whole tag, which is obvious, unlike half a configuration.
 *
 * Identity (the display name, the brand colours) and every privacy opt-out are deliberately absent:
 * both belong to the client record, not to whoever pasted the snippet. There is exactly one way to
 * configure each setting — `docs/embedding.md` is its host-facing table. Do not add a second.
 */
import { legacyLoaderRoute, safeLoaderPath } from './literals'

export type RoutingMode = 'query' | 'path'

/**
 * How the inline embed asks its filter questions on a wide box: `buttons`, a row of questions over
 * the map; or `panel`, every question open at once in a panel on the map's right.
 */
export type FilterLayout = 'buttons' | 'panel'

/** The query parameter the widget's route rides on, and the name of the boot-route setting. */
export const ROUTE_PARAM = 'atlas'

export type LoaderConfig = {
  /** The published SahajCloud client key. `null` when absent — the widget shows its config error. */
  key: string | null
  /** Render the Mapbox canvas. */
  map: boolean
  /**
   * Ask for a UI language. A page `?locale=` naming a locale the operator PUBLISHED outranks
   * this — it is a link someone shared or a host wrote, naming the language to open in. One naming
   * anything else is not a choice and falls through to here (`pageLocaleOverride`). Below this:
   * `<html lang>`, the browser, English.
   */
  locale?: string
  /**
   * The host's `theme`, verbatim. The widget reads it with `themeSetting` (`hooks/use-theme.ts`),
   * so the rule lives once, outside the bytes every host page loads.
   */
  theme?: string
  /** Where the widget's route lives. */
  routing: RoutingMode
  /**
   * The script's `base`, verbatim: in path routing, the page's own path, which the widget's routes
   * sit under (`/fr/map` serves `/fr/map/nl/amsterdam`). The widget checks it (`pageBase`), so the
   * rule lives once, outside the bytes every host page loads. Absent, a path embed reads its prefix
   * off the client record instead, which is deprecated.
   */
  base?: string
  /**
   * The script's `home` parameter, or its deprecated `atlas` alias — the embed's home view
   * (`homeRouteFor`), fixed per embed and guarded through `resolveRoute` below rather than read
   * raw. A route in the page's own `?atlas=` is the visitor's position, not this, and the widget
   * reads that itself.
   */
  home?: string
  /** The script still spells its home view `atlas=`, which `index.ts` warns about once. */
  alias: boolean
  /**
   * Does the PAGE's own URL name a route, in `?atlas=` or an old `#!/…` link?
   *
   * That is a visitor who followed a link, so the widget mounts **eagerly**. The script's default
   * is the host's own view, so with only that the widget stays lazy.
   */
  routeFromPage: boolean
  /**
   * `filters=panel`. A page's own layout, not the tenant's identity, so it is per embed: a site
   * whose visitors know a filter sidebar can ask for one on the page that shows them.
   */
  filters: FilterLayout
  /**
   * The script's `intro`, verbatim: the widget reads `true` or `1` as a line under the page heading
   * saying how to use the atlas (`optedIn`, `src/config/attributes.ts`), so the rule lives
   * outside the bytes every host page loads. Off otherwise: a host that never wrote it already has
   * its own words above the widget.
   */
  intro?: string
  /** The script's `collapse`, verbatim, read the same way: long inline lists start short. */
  collapse?: string
}

/**
 * The two spellings that switch something off, and nothing else: an integrator writes `false` or
 * `0`, and **anything else must leave the setting on**, so a typo can never silently disable a flow
 * the host relies on (`map=no` does not do what it looks like — `docs/embedding.md` states this). A
 * duplicate of `attributeEnabled` (`src/config/attributes.ts`), pinned by `literals.test.ts`.
 */
const enabled = (value: string | null): boolean => value !== 'false' && value !== '0'

/**
 * `path` only when asked for by name. Anything else is the default, and needs no host config.
 * Path routing needs to know which part of the pathname is the host's and which the widget's, and
 * the loader cannot work that out — on a deep link it sees `/map/nl/amsterdam` before the region
 * tree has loaded. The host owns the page, so the host says it, as `base` (sydevs/SahajAtlasWeb#667).
 */
const routingMode = (value: string | null): RoutingMode => (value === 'path' ? 'path' : 'query')

/** A panel only when asked for by name, like `routing=path`; anything else keeps the buttons. */
const filterLayout = (value: string | null): FilterLayout => (value === 'panel' ? value : 'buttons')

/** Absent and empty are the same answer — an empty `locale=` is not a language, nor `theme=` a theme. */
const text = (value: string | null): string | undefined => value || undefined

/**
 * The script's home view, and whether the page names a route of its own.
 *
 * `?atlas=` on the **page** URL means a visitor deep-linked, navigated, or followed a shared link:
 * it says where the visitor is, never what the home view is. `home=` on the **script** URL is the
 * host saying "the bare page shows this", `atlas=` on the script is the deprecated alias for it,
 * and `home` wins when both are present. An old `#!/…` link on the page is a deep link too, below
 * `?atlas=`: the widget keeps the fragment while it writes the parameter, so the fragment is older.
 *
 * Both sources pass through `safeLoaderPath`, the page's included — a hostile
 * `?atlas=//evil.example` on a clicked link is the more likely of the two to be an attack.
 */
export function resolveRoute(
  scriptValue: string | null,
  pageSearch: string | null | undefined,
  pageHash?: string | null,
): { home?: string; fromPage: boolean } {
  let raw: string | null = null

  try {
    raw = new URLSearchParams(pageSearch ?? '').get(ROUTE_PARAM)
  } catch {
    raw = null
  }

  return {
    home: safeLoaderPath(scriptValue),
    // The GUARDED value, not the raw presence of the parameter. A hostile `?atlas=//evil.example`
    // that `safeLoaderPath` rejects must not count as a deep link. Otherwise the widget would
    // mount eagerly and auto-open on a route it refused to honour.
    fromPage: !!(safeLoaderPath(raw) ?? legacyLoaderRoute(pageHash)),
  }
}

/**
 * Parse a loader script URL into the widget's configuration.
 *
 * This function takes both URLs as strings, so the whole thing is testable in the node lane with
 * no DOM. A URL that will not parse yields defaults instead of throwing. This code runs before
 * anything is on screen, in a page this project does not own. A throw here would take the host's
 * own scripts down with it. The widget's configuration-error screen is a better failure than a
 * broken page.
 */
export function parseConfig(
  scriptSrc: string | null | undefined,
  pageSearch?: string | null,
  pageHash?: string | null,
): LoaderConfig {
  let params: URLSearchParams

  try {
    params = new URL(String(scriptSrc), 'https://invalid.example').searchParams
  } catch {
    params = new URLSearchParams()
  }

  const alias = params.get(ROUTE_PARAM)
  const { home, fromPage } = resolveRoute(params.get('home') || alias, pageSearch, pageHash)

  return {
    key: params.get('key') || null,
    map: enabled(params.get('map')),
    locale: text(params.get('locale')),
    theme: text(params.get('theme')),
    routing: routingMode(params.get('routing')),
    base: text(params.get('base')),
    home,
    alias: !!alias,
    routeFromPage: fromPage,
    filters: filterLayout(params.get('filters')),
    intro: text(params.get('intro')),
    collapse: text(params.get('collapse')),
  }
}
