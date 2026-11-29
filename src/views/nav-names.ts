import type { TranslationKey } from '@/types/i18next'
import type { StackEntry } from '@/lib/shape'

import { isoCountryCode, resolveStack, searchedPlaceName } from '@/lib/shape'

/**
 * What a place in the widget is CALLED — for the Back button, for a drawer header no view has
 * rendered yet, and for a drawer panel no heading names.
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
  (key: TranslationKey, options: { defaultValue: string }): string
  (key: TranslationKey, options: { title: string }): string
  (key: TranslationKey, options: { place: string }): string
}

export type NavNaming = {
  t: NavTranslate
  /** A region's name by slug, from the cached region tree. */
  regionName?: (slug: string) => string | undefined
  /**
   * A country's name in the visitor's language, by its ISO code: the name RegionView's heading
   * shows, known before the region tree arrives, so a deep link never reads "GB" meanwhile.
   */
  countryName?: (code: string) => string | undefined
  /** A class's title by id, from the cached titles sliver. */
  eventName?: (id: number) => string | undefined
}

// A slug no cache names, made readable, so a person never reads a raw slug: "united-kingdom"
// reads "United Kingdom".
const readableSlug = (slug: string): string =>
  slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(' ')

/**
 * The name of one stack entry, or `undefined` where nothing true is known.
 *
 * ⚠ **This is the one derivation.** Back, the drawer's loading and error header
 * (`views/fallbacks.tsx`) and a panel's own name all read it, so no two of them can name the
 * same screen differently — a region panel reading "GB" beside "Back to United Kingdom" is the
 * failure that bought this (#533). Each `t()` carries a `defaultValue`, because the fallback
 * chrome may not throw.
 */
export function entryName(
  entry: StackEntry,
  { t, regionName, countryName, eventName }: NavNaming,
): string | undefined {
  switch (entry.kind) {
    case 'region': {
      const code = isoCountryCode(entry.slug)

      return (code && countryName?.(code)) || regionName?.(entry.slug) || undefined
    }
    case 'event':
      return eventName?.(entry.id) || undefined
    case 'register':
      return t('registration.form.title', { defaultValue: 'Register for this class' })
    case 'online':
      return t('online.title', { defaultValue: 'Online classes' })
    case 'search':
      return t('search.chrome.title', { defaultValue: 'Search' })
    case 'calendar':
      return t('calendar.title', { defaultValue: 'Calendar' })
    case 'filters':
      return t('filters.chrome.title', { defaultValue: 'Filters' })
  }
}

/**
 * What to call a place the caches do not name: its code where the slug is one ("GB"), its slug
 * made readable otherwise. Only a place has one — every other kind is named by a string that is
 * always there. The header leaves this out on purpose, and draws the title's line instead.
 */
const placeFallback = (entry: StackEntry): string | undefined =>
  entry.kind === 'region' ? isoCountryCode(entry.slug) || readableSlug(entry.slug) : undefined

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

  if (!entry) return t('common.chrome.back_to_world_map')

  if (entry.kind === 'search') {
    const place = searchedPlaceName(new URLSearchParams(query).get('q'))

    if (place) return t('common.chrome.back_to_results_near', { place })
  }

  // Only Register goes back to a class, which is still on screen behind it.
  if (entry.kind === 'event') return t('common.chrome.back_to_class')

  const title = entryName(entry, naming) || placeFallback(entry)

  return title ? t('common.chrome.back_to', { title }) : t('common.chrome.back')
}

/**
 * The drawer's name wherever no heading in it names it: what the page is called. The root always
 * takes its own, because its heading reads the same as the widget's own name, which a dialog
 * around the drawer can carry too (#533).
 *
 * A class is the one page whose name no cache-only read can reach on a deep link — nothing loads
 * the titles sliver on its route — so it takes a name of its own until its heading claims one.
 */
export function panelLabel(entry: StackEntry | null | undefined, naming: NavNaming): string {
  const { t } = naming

  if (!entry) return t('countries.a11y.panel_label')

  return entryName(entry, naming) || placeFallback(entry) || t('event.a11y.panel_label')
}
