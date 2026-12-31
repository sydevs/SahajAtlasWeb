import { type ReactNode, createContext, useContext } from 'react'
import { useQuery } from '@tanstack/react-query'

import { atlasConfigQuery } from '@/config/api/fetch'
import { hostHtmlLangDetector } from '@/config/i18n-options'
import { localesFrom } from '@/hooks/use-available-locales'
import { servedLocale } from '@/config/locale'
import { useLocalePick } from '@/config/store'
import embed from '@/config/embed'

/**
 * ⚠ **English is what a subtree with no `ServedLocale` above it reads**: the stories and the node
 * lane, where the declaration's compiled English is the only bundle there is.
 */
const ServedLocaleContext = createContext<string>('en')

/**
 * The locale every SahajCloud read keys on and asks for, resolved once by `ServedLocale`.
 *
 * ⚠ **Pair a locale-keyed query factory with this hook, never with `useLocale()`**, which reaches
 * this locale a fetch later: a read keyed on it fills a second wholesale key in the language the
 * page is leaving (#740). `useLocale()` stays the hook for copy, formatting and `lang`.
 */
export const useServedLocale = () => useContext(ServedLocaleContext)

/**
 * Resolves that locale, once, for every reader. `App` renders it around `AppShell` and the report
 * modal, its sibling.
 *
 * ⚠ **A provider, not a hook each reader calls**: one writer, around thirty readers, several per
 * results row (`docs/rules/i18n-and-state.md`).
 */
export function ServedLocale({ children }: { children: ReactNode }) {
  const { data, isFetched } = useQuery(atlasConfigQuery())
  const picked = useLocalePick((state) => state.picked)

  const served = servedLocale({
    hostLocale: embed.config.locale,
    htmlLang: hostHtmlLangDetector.lookup(),
    offered: localesFrom(data),
    offeredKnown: isFetched,
    picked,
    search: window.location.search,
  })

  return <ServedLocaleContext.Provider value={served}>{children}</ServedLocaleContext.Provider>
}
