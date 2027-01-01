import type { Locale } from '@/types'

import i18n from './i18n'
import { LOCALE_PARAM, hostHtmlLang, listedLocales, localeList } from './i18n-options'
import { translationsQuery } from './api/fetch'
import { queryClient } from './query-client'
import { KNOWN_LOCALES } from './a11y/a11y'
import embed from './embed'
import { useLocalePick } from './store'

import { reportInternalError } from '@/lib/report'
import { matchLocale } from '@/lib/shape/locale'

/**
 * The widget's locale, out of `offered`, and English where nothing below is offered: SahajCloud
 * refuses to save `availableLocales` without it. Narrowed BEFORE the fetch, because a bundle is one
 * request per locale, and asking for one nobody published is a round trip answered in English.
 *
 * Without a host `locale`: the page's `?locale=` where it is offered, then its `<html lang>`, or
 * the browser's language where it declares none. With one: a visitor's pick, the page's `?locale=`,
 * then its `<html lang>`, each only if listed, else the first listed. The browser is not asked
 * there: a host that lists its languages has chosen them.
 */
export function resolveLocale(args: {
  hostLocale: string | null | undefined
  search: string
  offered: readonly Locale[]
  picked: string | null
  htmlLang: string | null | undefined
  browserLang: string | undefined
}): Locale {
  const { offered, htmlLang } = args
  const list = localeList(args.hostLocale)
  const fromPage = new URLSearchParams(args.search).get(LOCALE_PARAM)

  if (!list.length)
    return (
      matchLocale(fromPage, offered) ?? matchLocale(htmlLang ?? args.browserLang, offered) ?? 'en'
    )

  const listed = listedLocales(list, offered)

  return (
    matchLocale(args.picked, listed) ??
    matchLocale(fromPage, listed) ??
    matchLocale(htmlLang, listed) ??
    listed[0] ??
    'en'
  )
}

/**
 * `resolveLocale` for this page. `published` is `null` until the published locales are known, and
 * `KNOWN_LOCALES` stands in, so the answer then changes only for a language on one list and not the
 * other.
 */
export const requestedLocale = (
  published: readonly Locale[] | null,
  picked: string | null,
): Locale =>
  resolveLocale({
    hostLocale: embed.config.locale,
    search: window.location.search,
    offered: published ?? KNOWN_LOCALES,
    picked,
    htmlLang: hostHtmlLang(),
    browserLang: navigator.language,
  })

/**
 * The page's own language, which the widget reports and SahajCloud files the page under: the same
 * answer with nothing of the visitor's in it, so every visitor and the nightly check name the same
 * one (sydevs/SahajCloud#1456).
 */
export const pageLocale = (args: {
  hostLocale: string | null | undefined
  offered: readonly Locale[]
  htmlLang: string | null | undefined
}): Locale => resolveLocale({ ...args, search: '', picked: null, browserLang: undefined })

/**
 * ⚠ **One writer is not one call at a time**, which is what this counter is for. A pick, or a
 * language that turns out unpublished, can ask again inside one bundle's fetch, so without it
 * whichever request settles LAST wins rather than whichever was asked for last (#168).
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
  void i18n.changeLanguage(requestedLocale(null, useLocalePick.getState().picked))
}

/**
 * The ONE writer of i18next's active language after that, with one caller: `AppShell`'s language
 * effect. PR #168 found why — with a mount effect, a picker and a parameter watcher each calling
 * `changeLanguage`, two can disagree within a frame and the loser wins on effect order. The locale
 * moves only once its bundle is in, so a switch takes the copy and the content together.
 *
 * ⚠ **English goes through this path too**, which is what lets an English copy edit in SahajCloud
 * reach a live widget with no deploy of this repo: the compiled English is only the fallback.
 */
export async function applyLocale(locale: Locale) {
  // Claimed BEFORE the await, so the ordering this establishes is call order, not
  // settle order. A request that is no longer the newest one applies nothing at all.
  const request = ++generation

  try {
    const bundle = await queryClient.ensureQueryData(translationsQuery(locale))

    if (request !== generation) return

    // Deep and overwriting, which only English needs: SahajCloud's wording wins, and the compiled
    // copy stays under any key it lacks.
    i18n.addResourceBundle(locale, 'translation', bundle, true, true)
    await i18n.changeLanguage(locale)
  } catch (error) {
    // A language nobody can read is worse than the wrong language, and the compiled English is
    // always there to land on. The locale moves with it, so the content is not left in a language
    // its buttons are not in.
    reportInternalError(error, `translations (${locale})`)

    // Reported either way — a failed read is worth knowing about whoever asked for it. But a
    // superseded request must not drag the widget back to English: a newer call is already
    // deciding, and its answer is the one the viewer asked for.
    if (request !== generation) return

    await i18n.changeLanguage('en')
  }
}
