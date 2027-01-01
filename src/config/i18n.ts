import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { bootResources, i18nSharedOptions } from './i18n-options'

i18n
  // pass the i18n instance to react-i18next.
  .use(initReactI18next)
  // init i18next
  // for all options read: https://www.i18next.com/overview/configuration-options
  .init({
    // This is dev only.
    // i18next's debug logging is per-key and chatty, and this bundle runs inside somebody else's page.
    // A host's console is not ours to fill. See issue #95.
    debug: import.meta.env.DEV,
    ...i18nSharedOptions,
    // The compiled copy's language, until `startLocale` names the widget's (`config/locale.ts`).
    // ⚠ Never i18next's detector library: it writes `i18nextLng` into the HOST page's storage
    // unless told not to (#95), and puts an unmatched tag where every reader takes the locale from.
    lng: 'en',
    /**
     * ⚠ **There is no backend, and this is why `init` resolves synchronously.** The declared
     * English is bundled, so i18next has a complete set the instant this module evaluates;
     * SahajCloud's copy arrives later through `applyLocale` (`config/locale.ts`), the only writer.
     * An HTTP backend made boot wait on a second origin, and `VITE_HOST` unset left it unresolved.
     */
    resources: bootResources,
    // Nothing is loaded asynchronously any more, so there is no reason to defer the first
    // resolution to a later tick. With this, `i18n.isInitialized` is true by the time an
    // importer's next statement runs, which is what lets `Widget.tsx` and the views drop their
    // `useSuspense: false` escape hatches.
    initAsync: false,
  })

export default i18n
