import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { bootResources, i18nSharedOptions } from '@/config/i18n-options'

// A self-contained i18next instance for Storybook: it talks to no API, and since #198 the app's own
// strings come from one, so this is the one place a story's copy can come from — the key
// declaration's own English, the text the widget boots with, read via `.storybook/preview.tsx`.
// English only: the offered languages come from `hooks/use-available-locales.ts` at runtime.
const storyI18n = i18n.createInstance()

storyI18n.use(initReactI18next).init({
  lng: 'en',
  ...i18nSharedOptions,
  // The app's own boot resources: without the screen-reader strings among them, every
  // `aria-label` they name read as its raw key in a story and to the accessibility gate.
  resources: bootResources,
})

// The toolbar's Direction. Right to left is the same English copy, since the library holds no other
// language, on an instance that answers as Arabic's would.
export const STORY_I18N = {
  ltr: storyI18n,
  rtl: Object.assign(storyI18n.cloneInstance(), { dir: () => 'rtl' as const }),
}
