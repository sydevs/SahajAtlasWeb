import { useQuery } from '@tanstack/react-query'

import { atlasConfigQuery } from '@/config/api/fetch'
import embed from '@/config/embed'
import { hostHtmlLangDetector } from '@/config/i18n-options'
import { servedLocale } from '@/config/locale'
import { useLocalePick } from '@/config/store'
import { localesFrom } from '@/hooks/use-available-locales'

/**
 * The locale every SahajCloud read keys on and asks for — `servedLocale` (`config/locale.ts`),
 * which says why it is not the language on screen.
 *
 * ⚠ **Pair a locale-keyed query factory with this hook, never with `useLocale()`**, which reaches
 * this locale a fetch later: a read keyed on it fills a second wholesale key in the language the
 * page is leaving (#740). `useLocale()` stays the hook for copy, formatting and `lang`.
 */
export const useServedLocale = (): string => {
  // ⚠ **Cache-only, and `useAvailableLocales` is not reused here.** This hook sits under every
  // SahajCloud read, the drawer chrome's cache-only ones included, so an observer of its own that
  // FETCHED would turn each of those into a request. `App`'s warm-up and `AppShell`'s own observer
  // are what fetch the config; a disabled observer still re-renders when their answer lands.
  const { data, isFetched: offeredKnown } = useQuery({ ...atlasConfigQuery(), enabled: false })
  const picked = useLocalePick((state) => state.picked)

  return servedLocale({
    hostLocale: embed.config.locale,
    htmlLang: hostHtmlLangDetector.lookup(),
    offered: localesFrom(data),
    offeredKnown,
    picked,
    // Guarded like `use-post-event-feedback`'s read of it: a presentational component this
    // hook now sits under is rendered through `renderToStaticMarkup` in the node lane.
    search: typeof window === 'undefined' ? '' : window.location.search,
  })
}
