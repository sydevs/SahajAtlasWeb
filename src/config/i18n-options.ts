// i18next options shared by the app's instance, `src/config/i18n.ts`, and the Ladle story
// instance, `.ladle/i18n.ts`, so the single namespace and the Ruby-style `%{...}` delimiters —
// shared with SahajCloud, which owns every string since #198 — cannot drift between the two.
// SahajCloud's `src/lib/translations/translator.ts` and WeMeditateWeb's `lib/i18n/i18n.ts` read
// them the same way. Keep this side-effect-free: Ladle imports it without the language detector.
//
// ⚠ **No `supportedLanguages` list here, which is the point of #198.** Which languages the widget
// offers is an operator's decision, read at runtime (`hooks/use-available-locales.ts`), so a list
// compiled in here could only be stale; `preferredLocale` below narrows against the live set.
import { DECLARED_ENGLISH } from './translations'
import { EN_A11Y, withA11y } from './a11y/a11y'

import { WIDGET_SCOPE_CLASS } from '@/lib/scope'

/**
 * The widget's language, as a link on the host page's own URL names it. Read, never written: the
 * detector below reads it, and a visitor's pick in `LanguageMenu` lasts the page load, so the
 * parameter is always a host's or a sharer's statement. `hrefFor` and `pathHrefFor` preserve
 * parameters they do not own, so it survives every in-widget navigation and rides along in
 * anything the visitor copies.
 *
 * ⚠ `feedback-param.ts` (#164) is the other top-level name the widget knows besides `atlas`: read
 * once on arrival and then REMOVED. `docs/embedding.md` documents the two separately.
 */
export const LOCALE_PARAM = 'locale'

// `i18next-browser-languagedetector`'s DEFAULTS are wrong for an embedded widget (issue #95): its
// `caches: ['localStorage']` WRITES `i18nextLng` onto the HOST page's origin — undeclared storage
// on a domain that is not ours. So detection is spelled out and persists nothing; the host sets the
// language per page load, and the client record's `locale` is not read (the ⚠ in `types/client.ts`).
/**
 * The host page's declared language — `<html lang>`, the one declaration every CMS already sets.
 * **The widget's content should match the page it is embedded in**, so a Dutch site wants a Dutch
 * atlas whatever the visitor's browser prefers. It sits below the explicit `locale` on the script
 * URL or `?locale=` on the page, and above the browser, which is a guess about the visitor.
 *
 * ⚠ **Deliberately NOT i18next's built-in `htmlTag` detector**, which would read our OWN shell: the
 * standalone build is `<html class="sy-atlas" lang="en">`, a placeholder describing nothing, so the
 * built-in would pin every standalone visitor to English. The scope class is the discriminator, and
 * a host's page never carries it on `<html>`.
 */
export const hostHtmlLangDetector = {
  name: 'hostHtmlLang',
  lookup: () => {
    if (typeof document === 'undefined') return undefined

    const root = document.documentElement

    if (root.classList.contains(WIDGET_SCOPE_CLASS)) return undefined

    return root.getAttribute('lang')?.trim() || undefined
  },
}

export const i18nDetectionOptions = {
  order: ['querystring', 'hostHtmlLang', 'navigator'],
  lookupQuerystring: LOCALE_PARAM,
  caches: [],
  // A frame's `?locale=` may list languages (`en,fr`); until `AppShell` applies the real choice,
  // detection holds the first.
  convertDetectedLanguage: (detected: string) => {
    const language = localeList(detected)[0] ?? ''

    return /^(cimode|dev)$/i.test(language) ? 'en' : language
  },
}

/**
 * What an instance boots with, before SahajCloud answers: the English the declaration's `default`s
 * describe (`config/translations/`), with the English screen-reader strings riding in its place
 * (`config/a11y/`). Every other locale's arrive inside its SahajCloud bundle
 * (`translationsQuery`).
 */
export const bootResources = { en: { translation: withA11y(DECLARED_ENGLISH, EN_A11Y) } }

export const i18nSharedOptions = {
  fallbackLng: 'en',
  // One namespace. SahajCloud serves a locale's whole bundle as one document with nested keys
  // (`event.display.chip_today`), which i18next resolves natively, so the old `common`/`events`
  // split has nothing left to divide.
  defaultNS: 'translation',
  ns: ['translation'],
  // shortcut: a blank translation renders blank, not as English. Drop this line, and its twin in
  // `types/i18next.d.ts`, to take i18next's default once falling back is wanted (#92).
  returnEmptyString: true,
  interpolation: {
    escapeValue: false, // React escapes by default
    prefix: '%{',
    suffix: '}',
  },
  react: {
    // `applyLocale` ADDS a locale's bundle after init, so a component must re-render when a
    // bundle lands, not only when the language changes: without this a `?locale=fr` page whose
    // French bundle arrives after mount keeps painting English. ⚠ Shared, not app-only —
    // react-i18next reads these per instance, so Ladle's story instance has only what this holds.
    bindI18nStore: 'added',
  },
}

/**
 * The language to actually show, narrowed BEFORE the fetch: a bundle is one request per locale, so
 * asking for a language nobody published is a guaranteed round trip answered in English, with the
 * wrong locale left in the query key. Four steps, each a case the widget sees:
 *
 * 1. an exact match, case-folded (`PT-br` on a host's `<html lang>` is `pt-BR`); 2. the base tag
 * (a `de-DE` browser wants the `de` bundle); 3. a regional variant of it (`pt` gets `pt-BR` where
 * that is the only Portuguese published, which beats English); 4. English, which SahajCloud
 * refuses to save an `availableLocales` without, so it is a floor rather than a hope.
 *
 * Pure, so `use-available-locales.ts` stays the only place deciding what the set IS.
 */
export function preferredLocale(requested: string | null | undefined, offered: string[]): string {
  return (
    matchLocale(requested, offered) ??
    offered.find((locale) => locale.toLowerCase() === 'en') ??
    'en'
  )
}

/** `preferredLocale`'s first three steps: the offered locale a request means, or none. */
export function matchLocale(
  requested: string | null | undefined,
  offered: readonly string[],
): string | undefined {
  const wanted = requested?.trim().toLowerCase()

  if (!wanted) return undefined

  const exact = offered.find((locale) => locale.toLowerCase() === wanted)

  if (exact) return exact

  const base = wanted.split('-')[0]

  return (
    offered.find((locale) => locale.toLowerCase() === base) ??
    offered.find((locale) => locale.toLowerCase().split('-')[0] === base)
  )
}

/**
 * The script's `locale`, which may list several languages: `en,fr,de`. Trimmed, with empty items
 * dropped. The loader hands it over verbatim, so this rule stays out of the bytes every host loads.
 */
export function localeList(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * The host's listed languages the operator has published, each spelled as offered, in the host's
 * order and once each. The language picker offers these, and shows only when there are two.
 */
export function listedLocales(list: readonly string[], offered: readonly string[]): string[] {
  const listed = list.map((item) => matchLocale(item, offered)).filter((item) => item !== undefined)

  return [...new Set(listed)]
}

/**
 * The language a host's `locale` list opens in: the page's `?locale=` if it is listed, else the
 * page's `<html lang>` if it is listed, else the first listed. A list of one always answers itself,
 * so a single `locale=fr` needs no rule of its own. The browser is not asked: a host that lists its
 * languages has said which the widget speaks.
 */
export function listedChoice(
  listed: readonly string[],
  pageLocale: string | null | undefined,
  htmlLang: string | null | undefined,
): string | undefined {
  return matchLocale(pageLocale, listed) ?? matchLocale(htmlLang, listed) ?? listed[0]
}

// NB: the widget theme root's `dir` attribute derives from `i18n.dir(locale)` in `Widget.tsx`.
// That function reads i18next's maintained RTL list. This file has no hand-rolled RTL set.
