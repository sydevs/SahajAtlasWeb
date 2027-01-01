import type { TranslationTree } from '@/types'

import i18n from './i18n'
import {
  LOCALE_PARAM,
  hostHtmlLangDetector,
  listedLocales,
  localeList,
  matchLocale,
  preferredLocale,
} from './i18n-options'
import { translationsQuery } from './api/fetch'
import { queryClient } from './query-client'
import { KNOWN_LOCALES } from './a11y/a11y'
import embed from './embed'
import { useLocalePick } from './store'

import { reportInternalError } from '@/lib/report'

/**
 * A host list's language: the page's `?locale=`, then its `<html lang>`, each only if listed, else
 * the first listed. The browser is not asked: a host that lists its languages has chosen them.
 */
const listedChoice = (
  listed: readonly string[],
  pageLocale: string | null | undefined,
  htmlLang: string | null | undefined,
) => matchLocale(pageLocale, listed) ?? matchLocale(htmlLang, listed) ?? listed[0]

/** The language detected as the page loaded. Kept, since `applyLocale` moves `i18n.language`. */
const detectedLocale = i18n.language

/**
 * The widget's locale, out of `offered`. With a host `locale` list: a visitor's pick, then
 * `listedChoice`, over the listed locales that are offered. Without one: the page's `?locale=`,
 * then the detected language. English where none of them is offered.
 */
export function resolveLocale(args: {
  hostLocale: string | null | undefined
  search: string
  offered: readonly string[]
  picked: string | null
  htmlLang: string | null | undefined
  detected: string
}): string {
  const { offered } = args
  const list = localeList(args.hostLocale)
  const fromPage = new URLSearchParams(args.search).get(LOCALE_PARAM)

  if (!list.length) return matchLocale(fromPage, offered) ?? preferredLocale(args.detected, offered)

  const listed = listedLocales(list, offered)

  return (
    matchLocale(args.picked, listed) ??
    listedChoice(listed, fromPage, args.htmlLang) ??
    preferredLocale(null, offered)
  )
}

/**
 * `resolveLocale` for this page. `offered` is `null` until the published locales are known, and
 * every locale SahajCloud defines stands in: a language it defines but has not published is then
 * the one case that can still change.
 */
export const requestedLocale = (offered: readonly string[] | null): string =>
  resolveLocale({
    hostLocale: embed.config.locale,
    search: window.location.search,
    offered: offered ?? KNOWN_LOCALES,
    picked: useLocalePick.getState().picked,
    htmlLang: hostHtmlLangDetector.lookup(),
    detected: detectedLocale,
  })

/**
 * The page's own language, which the widget reports and SahajCloud files the page under: the host
 * list's choice with no page `?locale=` or pick, else `<html lang>`, so every visitor and the
 * nightly check name the same one (sydevs/SahajCloud#1456).
 */
export function pageLocale(args: {
  hostLocale: string | null | undefined
  offered: readonly string[]
  htmlLang: string | null | undefined
}): string {
  const list = localeList(args.hostLocale)
  const own = list.length
    ? (listedChoice(listedLocales(list, args.offered), null, args.htmlLang) ?? list[0])
    : args.htmlLang

  return preferredLocale(own, args.offered)
}

/**
 * ⚠ **One writer is not one call at a time**, which is what this counter is for. Two picks inside
 * one bundle's fetch, or a boot whose language turns out unpublished, leave two requests in flight,
 * so without it whichever settles LAST wins rather than whichever was asked for last (#168).
 */
let generation = 0

/**
 * Names the locale before the first render, so every reader — a query key, a date, `lang` — has
 * the one the page opens in from the start (#740). Its copy is still on the way, and the compiled
 * English shows until `applyLocale` adds it.
 *
 * ⚠ **Before React, never in a render**: a language change re-renders every reader.
 */
export function startLocale(): void {
  generation += 1
  void i18n.changeLanguage(requestedLocale(null))
}

/**
 * The ONE writer of i18next's active language after the boot. Everything else asks it to switch.
 *
 * PR #168 found why: with `changeLanguage` called from a mount effect, a picker and a parameter
 * watcher, two can disagree within a frame and the loser wins on effect order, and each call site
 * then owns its own answer to "has this locale's bundle arrived?". So there is one caller,
 * `AppShell`'s language effect, handing it what `requestedLocale` answered.
 *
 * The locale moves only once its bundle is in, so a switch takes the copy and the content together.
 *
 * ⚠ **English goes through this path too.** The declaration's English is the boot resource and the
 * last-resort fallback, not the final word — routing `en` through the same fetch-and-add is what
 * lets an English copy edit in SahajCloud reach a live widget with no deploy of this repo.
 */
export async function applyLocale(locale: string) {
  // Claimed BEFORE the first await, so the ordering this establishes is call order, not
  // settle order. A request that is no longer the newest one applies nothing at all.
  const request = ++generation

  try {
    // A cached bundle applies synchronously, with no await between the read and the change — the
    // case the boot warm-up (`api.warmTranslations`) exists to create: a `?locale=fr` page that
    // fetched French beside `clients/me` reaches this line with the bundle already cached, and
    // never paints an English frame.
    const cached = queryClient.getQueryData<TranslationTree>(translationsQuery(locale).queryKey)

    if (cached) return void applyBundle(locale, cached)

    const bundle = await queryClient.ensureQueryData(translationsQuery(locale))

    if (request !== generation) return

    applyBundle(locale, bundle)
  } catch (error) {
    // A language nobody can read is worse than the wrong language. English is always present as a
    // bundled resource, so this branch always has somewhere to land. The locale moves with it, so
    // the content goes English too rather than staying in a language its buttons are not in.
    reportInternalError(error, `translations (${locale})`)

    // Reported either way — a failed read is worth knowing about whoever asked for it. But a
    // superseded request must not drag the widget back to English: a newer call is already
    // deciding, and its answer is the one the viewer asked for.
    if (request !== generation) return

    await i18n.changeLanguage('en')
  }
}

// `deep` and `overwrite` are both true: a CMS bundle REPLACES what is held for that locale rather
// than merging under it. For `en` that is the point — the snapshot is a floor, and a key the CMS
// has since reworded must win over the copy compiled in at build time.
const applyBundle = (locale: string, bundle: TranslationTree) => {
  i18n.addResourceBundle(locale, 'translation', bundle, true, true)

  return i18n.changeLanguage(locale)
}
