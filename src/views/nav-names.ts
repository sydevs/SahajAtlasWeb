import type { TranslationKey } from '@/types/i18next'
import type { NamedPlace, StackEntry } from '@/lib/shape'
import type { RegionLevel } from '@/types'

import {
  isOnlineResults,
  ownSubtitle,
  placeName,
  resolveStack,
  searchedPlaceName,
  slugPlaceName,
  submitTitleKey,
} from '@/lib/shape'

/**
 * What a place in the widget is CALLED, for the Back button.
 *
 * Names come from caches the app has already filled, read cache-only, so a miss costs the
 * specific name and never the control. This is pure, so it tests without pulling mapbox-gl, vaul
 * and every eager view into the node lane. The caches arrive as plain data for the same reason.
 */

/**
 * Only the shapes of call this module makes, narrower than i18next's `TFunction` on purpose, so the
 * `t` from either `useTranslation()` or `useLocale()` fits without a cast.
 * ⚠ Separate signatures, not one with `options?`: under `strictInterpolationChecks`, on by default
 * since i18next 27, `TFunction` takes a key with options or a key alone, and neither matches one.
 */
type NavTranslate = {
  (key: TranslationKey): string
  (key: TranslationKey, options: { title: string }): string
  (key: TranslationKey, options: { place: string }): string
}

export type NavNaming = {
  t: NavTranslate
  /** What the cached region tree says about a slug: a country is named by its `isoCode`. */
  regionNode?: (slug: string) => NamedPlace | undefined
  /**
   * A country's name in the visitor's language, by its ISO code: the name RegionView's heading
   * shows, known before the region tree arrives, so a deep link never reads "GB" meanwhile.
   */
  countryName?: (code: string) => string | undefined
  /** In the inline embed, whose first screen is the list of every class rather than a world map. */
  inline?: boolean
}

/** The place a page is about, in whatever shape its caller already holds it: a node of the
 *  cached region tree, or the page's own view-model. */
type HeaderPlace = {
  countryCode?: string | null
  name?: string | null
  level?: RegionLevel | null
  subtitle?: string | null
}

export type HeaderNaming = {
  t: NavTranslate
  place?: HeaderPlace
  countryName?: (code: string) => string | undefined
  /** A class is named by its own data rather than by its kind, so its caller resolves it. */
  eventTitle?: string
}

/** A page's header text: what it is called, and the line under it. */
export type PageHeader = { title?: string; subtitle?: string }

/**
 * What one page's header says. The page itself and the chrome that stands in for it while it
 * loads both read this, so neither can draw a line the other does not (#494), and a place is
 * named the same way wherever its data came from.
 */
export function pageHeader(
  kind: StackEntry['kind'] | undefined,
  { t, place, countryName, eventTitle }: HeaderNaming,
): PageHeader {
  switch (kind) {
    case 'region':
      return { title: placeName(place, countryName), subtitle: ownSubtitle(place) }
    case 'online':
      return { title: onlineTitle(t, placeName(place, countryName)) }
    case 'register':
      return {
        title: t('registration.form.title'),
        subtitle: t('registration.form.reassurance'),
      }
    case 'event':
      return { title: eventTitle }
    case 'search':
      return { title: t('search.chrome.title') }
    case 'calendar':
      return { title: t('calendar.title') }
    case 'filters':
      return { title: t('filters.chrome.title') }
    case 'add':
    case 'correct':
      return { title: t(submitTitleKey(kind)) }
    default:
      return {}
  }
}

/**
 * Whether a route is the online classes in their own right: the world list (or older results)
 * narrowed to online. The heading over it and the Back label to it both ask this.
 */
export const isOnlineList = (entry: StackEntry | undefined, params: URLSearchParams): boolean =>
  leadsWithGeocoder(entry) && isOnlineResults(params)

/** An online page's heading, naming its place where it has one. The inline heading says it too. */
export const onlineTitle = (t: NavTranslate, place?: string) =>
  place ? t('countries.online_place_title', { place }) : t('countries.online_page_title')

/** The name of one stack entry, or `undefined` where nothing true is known. */
function entryName(entry: StackEntry, naming: NavNaming): string | undefined {
  const { t, regionNode, countryName } = naming

  if (entry.kind === 'region')
    return slugPlaceName(entry.slug, regionNode?.(entry.slug), countryName)

  // A class is named by `backLabel`, and `register` is a leaf, so neither can be somewhere to
  // go back to.
  if (entry.kind === 'event' || entry.kind === 'register') return undefined
  // Back names the short form its row on the list did, not the page's full heading.
  if (entry.kind === 'online') return t('countries.online_title')

  return pageHeader(entry.kind, { t }).title
}

/**
 * What Back says, for the route it goes to (`backStep`). "Back to" is said every time: on
 * a class opened from a poster, a bare "Lipanská 873/4" reads as an address, not a way back.
 * The two that name no place are whole sentences, so a translator can reorder them. A results
 * page names the place searched, so someone leaving a class knows what they will find there.
 */
export function backLabel(route: string, naming: NavNaming): string {
  const [pathname, query = ''] = route.split('?')
  const entry = resolveStack(pathname).at(-1)
  const { t } = naming
  const params = new URLSearchParams(query)

  if (isOnlineList(entry, params))
    return t('common.chrome.back_to', { title: t('countries.online_title') })

  if (!entry)
    return t(
      naming.inline ? 'common.chrome.back_to_all_classes' : 'common.chrome.back_to_world_map',
    )

  if (entry.kind === 'search') {
    const place = searchedPlaceName(params.get('q'))

    if (place) return t('search.results.back_to', { place })
  }

  // Only Register goes back to a class, which is still on screen behind it.
  if (entry.kind === 'event') return t('common.chrome.back_to_class')

  const title = entryName(entry, naming)

  return title ? t('common.chrome.back_to', { title }) : t('common.chrome.back')
}

/**
 * Whether this route's chrome leads with the geocoder, rather than a title — the root and the
 * search view, which get the header their own view would render. Both the chrome, to render the
 * field, and the body, to suppress its own, read this, so the screen cannot draw two: it is
 * `docs/rules/i18n-and-state.md`'s "`visibleActions` narrows by surface" invariant in code.
 */
export const leadsWithGeocoder = (
  entry: StackEntry | undefined,
  // This is a type predicate, not a plain boolean. The chrome early-returns on it, and the
  // code after that return reads `entry.slug`/`entry.id`. So it must narrow away `undefined`
  // and the search variant, exactly as the inline check it replaced did.
): entry is undefined | Extract<StackEntry, { kind: 'search' }> => !entry || entry.kind === 'search'

/**
 * Whether this route's view puts a search field under its title — a place page. The chrome
 * mirrors that band, so nothing moves when the view arrives, and the body reads the same
 * answer so it never draws a second field under it.
 */
export const hasFieldBand = (entry: StackEntry | undefined) => entry?.kind === 'region'

/** Whether this route's chrome holds a place search: leading it, or under the place's title. */
export const hasSearchChrome = (entry: StackEntry | undefined) =>
  leadsWithGeocoder(entry) || hasFieldBand(entry)
