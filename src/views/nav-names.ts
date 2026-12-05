import type { TranslationKey } from '@/types/i18next'
import type { StackEntry } from '@/lib/shape'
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
 * Only the shapes of call this module makes. Narrower than i18next's `TFunction` on purpose, so
 * the `t` from either `useTranslation()` or `useLocale()` fits without a cast.
 *
 * ⚠ Separate signatures, not one with `options?`. Under `strictInterpolationChecks`, on by
 * default since i18next 27, `TFunction` takes a key with options or a key alone, and an optional
 * parameter matches neither.
 */
type NavTranslate = {
  (key: TranslationKey): string
  (key: TranslationKey, options: { title: string }): string
  (key: TranslationKey, options: { place: string }): string
}

export type NavNaming = {
  t: NavTranslate
  /**
   * What the cached region tree says about a slug. The LEVEL comes with the name because only a
   * country's slug is its ISO code — `slugPlaceName` owns why.
   */
  regionNode?: (slug: string) => { level?: string | null; name?: string | null } | undefined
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
export type HeaderPlace = {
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

  if (!entry)
    return t(
      naming.inline ? 'common.chrome.back_to_all_classes' : 'common.chrome.back_to_world_map',
    )

  if (entry.kind === 'search') {
    const params = new URLSearchParams(query)
    const place = searchedPlaceName(params.get('q'))

    if (place) return t('search.results.back_to', { place })
    // The first screen's "Online classes" row opens the results narrowed to online.
    if (isOnlineResults(params))
      return t('common.chrome.back_to', { title: t('countries.online_title') })
  }

  // Only Register goes back to a class, which is still on screen behind it.
  if (entry.kind === 'event') return t('common.chrome.back_to_class')

  const title = entryName(entry, naming)

  return title ? t('common.chrome.back_to', { title }) : t('common.chrome.back')
}
