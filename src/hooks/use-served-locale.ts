import { createContext, useContext } from 'react'

/**
 * The locale every SahajCloud read keys on and asks for, resolved once by `App`'s `ServedLocale`.
 *
 * ⚠ **Pair a locale-keyed query factory with this hook, never with `useLocale()`**, which reaches
 * this locale a fetch later: a read keyed on it fills a second wholesale key in the language the
 * page is leaving (#740). `useLocale()` stays the hook for copy, formatting and `lang`.
 *
 * ⚠ **This module imports `react` and nothing else**, because thirty-odd modules import it and the
 * node lane mocks none of its graph. The writer's own imports stay with the writer, in `App.tsx`.
 */
export const useServedLocale = () => useContext(ServedLocaleContext)

/**
 * ⚠ **English is what a subtree with no `ServedLocale` above it reads**: the stories and the node
 * lane, where the declaration's compiled English is the only bundle there is.
 */
export const ServedLocaleContext = createContext<string>('en')
