import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import appI18n from '@/config/i18n'
import { bootResources, i18nSharedOptions } from '@/config/i18n-options'

// A self-contained i18next instance for Storybook: it talks to no API, and since #198 the app's own
// strings come from one, so this is the one place a story's copy can come from — the key
// declaration's own English, the text the widget boots with, read via `.storybook/preview.tsx`.
// English only: the offered languages come from `hooks/use-available-locales.ts` at runtime.
const storyI18n = i18n.createInstance()

// `activeLocale()` reads the app's own instance, which detects the browser's language. Pinned, so a
// story seeds the keys its view reads in any browser.
void appI18n.changeLanguage('en')

storyI18n.use(initReactI18next).init({
  lng: 'en',
  ...i18nSharedOptions,
  // The app's own boot resources: without the screen-reader strings among them, every
  // `aria-label` they name read as its raw key in a story and to the accessibility gate.
  resources: bootResources,
})

// The toolbar's Direction, in English either way. A second instance, not a `DirectionProvider`:
// the whole-widget story's `App` mounts its own `Providers`, which asks i18n for the direction.
export const STORY_I18N = {
  ltr: storyI18n,
  rtl: Object.assign(storyI18n.cloneInstance(), { dir: () => 'rtl' as const }),
}
