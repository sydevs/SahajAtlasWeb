// @imoaazahmed originally wrote this file.
// This version reworks it to track i18next's active language reactively. See #35.
// So every consumer relocalizes together on a language change.

import type { Locale } from '@/types'
import type { i18n as I18n } from 'i18next'

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { baseLanguage } from '@/lib/shape/locale'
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

  // This subscribes to i18next's `languageChanged` event, so every consumer re-reads the locale at once
  // when `applyLocale` moves it. A per-instance copy left each consumer's country names in
  // the old language until it remounted, since its `Intl.DisplayNames` never rebuilt.
  const subscribe = useCallback(
    (onChange: () => void) => {
      i18n.on('languageChanged', onChange)

      return () => i18n.off('languageChanged', onChange)
    },
    [i18n],
  )
  // ⚠ Never `i18n.resolvedLanguage`, which stays English until the copy lands, a fetch later: every
  // query key reads this, so a German page would download the feed and the tree twice (#740).
  const getSnapshot = useCallback(() => (i18n.language || 'en') as Locale, [i18n])
  const locale = useSyncExternalStore<Locale>(subscribe, getSnapshot, () => 'en')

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
    languageCode: baseLanguage(locale),
    languageLabel,
    countryName,
  }
}
