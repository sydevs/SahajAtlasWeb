// @imoaazahmed originally wrote this file.
// This version reworks it to track i18next's active language reactively. See #35.
// So every consumer relocalizes together on a language change.
// ⚠ This is the language on SCREEN, for copy, formatting and `lang`. A SahajCloud read keys on
// `useServedLocale` instead, which reaches the page's language a fetch sooner (#740).

import type { i18n as I18n } from 'i18next'

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { browserRegion, regionalLocale } from '@/lib/time'

// This holds one `Intl.DisplayNames` per locale and type, for the widget's lifetime.
// This is keyed here, not held in a component memo, because every list card calls `useLocale`.
// A deep results list would otherwise construct a pair per row.
// This cache stays bounded by the locale count.
const displayNamesCache = new Map<string, Intl.DisplayNames>()

const displayNames = (locale: string, type: 'language' | 'region'): Intl.DisplayNames => {
  const key = `${locale}:${type}`
  const cached = displayNamesCache.get(key)

  if (cached) return cached

  const created = new Intl.DisplayNames(locale, { type })

  displayNamesCache.set(key, created)

  return created
}

// How many bundles have landed on an instance (`bindI18nStore`), for a cache shared between
// components, which cannot key on a `t` each caller holds its own of.
// ⚠ Keyed on the store, and counted there: the instance never re-emits `added`. Its one listener
// is never removed, and the store is a module singleton, so that is one for the page's life.
const copyRevisions = new WeakMap<object, { count: number }>()

function copyRevision({ store }: I18n): number {
  let revision = copyRevisions.get(store)

  if (!revision) {
    const counted = { count: 0 }

    store.on('added', () => {
      counted.count += 1
    })
    copyRevisions.set(store, counted)
    revision = counted
  }

  return revision.count
}

export function useLocale() {
  // This hands back `t` alongside the locale, because this hook already holds it.
  // A caller that needs both would otherwise call `useTranslation` a second time on the same component.
  // That would double the i18next subscription, and its per-render `getFixedT`, for a value the first call could have returned.
  const { t, i18n } = useTranslation()

  // This subscribes to i18next's `languageChanged` event, so every consumer re-reads the active language at once
  // when the detected locale's bundle lands. A per-instance copy left consumers such as `CountriesView`'s `regionNames`
  // on a stale locale until they remounted, since their `Intl.DisplayNames` never rebuilt.
  const subscribe = useCallback(
    (onChange: () => void) => {
      i18n.on('languageChanged', onChange)

      return () => i18n.off('languageChanged', onChange)
    },
    [i18n],
  )
  const getSnapshot = useCallback(() => i18n.resolvedLanguage || 'en', [i18n])
  const locale = useSyncExternalStore(subscribe, getSnapshot, () => 'en')

  // `displayNames` caches per locale at module scope, not per hook instance: `useMemo` is scoped
  // to the component, so a results list up to `MAX_REVEAL` rows held one pair of ICU objects per
  // row. Constructing `Intl.DisplayNames` is not cheap and depends on nothing but the locale, so
  // one pair per language lasts the widget's lifetime, as `formatDistance` already does.
  const languageNames = useMemo(() => displayNames(locale, 'language'), [locale])
  const regionNames = useMemo(() => displayNames(locale, 'region'), [locale])

  // This is a guarded language-name lookup.
  // `Intl.DisplayNames.of` throws on a malformed code, so this falls back to the raw code.
  // The filter form and the active-filter chips use this.
  const languageLabel = useCallback(
    (code: string) => {
      try {
        return languageNames.of(code) ?? code
      } catch {
        return code
      }
    },
    [languageNames],
  )

  // The guarded country-name lookup the place-naming rules take as a parameter.
  // `Intl.DisplayNames.of` throws on a malformed code, and a pure rule in `lib/` is the wrong
  // place for that to surface. It sits here beside `languageLabel` so no surface wraps
  // `regionNames` itself; `place-naming.test.ts` refuses a second reader of the instance.
  const countryName = useCallback(
    (code: string) => {
      try {
        return regionNames.of(code)
      } catch {
        return undefined
      }
    },
    [regionNames],
  )

  return {
    t,
    locale,
    copyRevision: copyRevision(i18n),
    // The locale every date, time and distance is written in: the page's language, formatted the
    // way the visitor's browser region writes it (`regionalLocale`).
    formatLocale: regionalLocale(locale),
    formatRegion: browserRegion(),
    languageCode: locale.split('-')[0],
    languageNames,
    languageLabel,
    regionNames,
    countryName,
  }
}
