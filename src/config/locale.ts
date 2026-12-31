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

/**
 * The locale the boot warm-up fetches, which must AGREE with what `applyLocale` asks for a beat
 * later, or it pays for a request nobody reads and #168's visible flip happens anyway.
 *
 * ⚠ **`availableLocales` has not arrived yet** (it is the other half of the warm-up), so a host's
 * list is resolved against itself rather than its published part. A `?locale=` the choice lands on
 * is warmed VERBATIM, since `preferredLocale` takes an exact match first; anything else is
 * base-tagged, as its second step resolves it (`de-DE` → `de`).
 */
export function bootLocale(search: string, hostLocale?: string | null): string {
  const list = localeList(hostLocale)
  const fromPage = new URLSearchParams(search).get(LOCALE_PARAM)?.trim()

  // English last: `i18n.language` is TYPED `string` and is only one once i18next has initialised,
  // so without it this returns `undefined` and a reader keys a wholesale cache on it.
  const choice =
    listedChoice(list, fromPage, hostHtmlLangDetector.lookup()) || fromPage || i18n.language || 'en'

  return choice.toLowerCase() === fromPage?.toLowerCase() ? choice : choice.split('-')[0]
}

/**
 * Which of the PUBLISHED languages the page is asking for. Without a host `locale`: a page
 * `?locale=` naming one, then i18next's detected tag. With one: a visitor's pick, then
 * `listedChoice`, over the listed languages the operator published.
 *
 * ⚠ **The parameter is re-read against the offered set, not left to the detector that already
 * read it**, which never saw the loader script's `locale=` and narrows a regional tag by its own
 * rules.
 */
export function requestedLocale(args: {
  hostLocale: string | null | undefined
  search: string
  offered: string[]
  picked: string | null
  htmlLang: string | null | undefined
}): string {
  const list = localeList(args.hostLocale)
  const fromPage = new URLSearchParams(args.search).get(LOCALE_PARAM)

  if (!list.length) return matchLocale(fromPage, args.offered) ?? i18n.language

  const listed = listedLocales(list, args.offered)

  return (
    matchLocale(args.picked, listed) ?? listedChoice(listed, fromPage, args.htmlLang) ?? list[0]
  )
}

/**
 * The locale the widget has resolved to SERVE: what every SahajCloud read keys on and asks for
 * (`useServedLocale`), and what `AppShell` hands `applyLocale`.
 *
 * It LEADS the language on screen by a fetch, since i18next cannot switch before the bundle
 * lands, so a read keyed on `useLocale()` keys on the language the page is LEAVING and downloads
 * the feed and the region tree a second time (#740).
 *
 * ⚠ **Until the offered set lands this is `bootLocale`** — the key the boot warm-up already
 * committed to, so a reader that runs first hits that warm instead of filling a second one.
 * Resolving against the `['en']` floor is what filled it.
 */
export function servedLocale(args: {
  hostLocale: string | null | undefined
  search: string
  offered: string[]
  offeredKnown: boolean
  picked: string | null
  htmlLang: string | null | undefined
}): string {
  if (!args.offeredKnown) return bootLocale(args.search, args.hostLocale)

  return preferredLocale(requestedLocale(args), args.offered)
}

/**
 * The page's own language, which the widget reports and SahajCloud files the page under: the host
 * list's choice with no page `?locale=` or pick, else `<html lang>`, so every visitor and the
 * nightly check name the same one (sydevs/SahajCloud#1456).
 */
export function pageLocale(args: {
  hostLocale: string | null | undefined
  offered: string[]
  htmlLang: string | null | undefined
}): string {
  const list = localeList(args.hostLocale)
  const own = list.length
    ? (listedChoice(listedLocales(list, args.offered), null, args.htmlLang) ?? list[0])
    : args.htmlLang

  return preferredLocale(own, args.offered)
}

/**
 * ⚠ **One writer is not the same as one call at a time**, which is what this counter is for. Two
 * picks inside one bundle's fetch leave two requests in flight, so without it whichever settles
 * LAST wins rather than whichever was asked for last (#168 through one function).
 */
let generation = 0

/**
 * The ONE writer of i18next's active language. Everything else asks it to switch.
 *
 * PR #168 found why: with `changeLanguage` called from a mount effect, a picker and a parameter
 * watcher, two can disagree within a frame and the loser wins on effect order, and each call site
 * then owns its own answer to "has this locale's bundle arrived?". So there is one caller,
 * `AppShell`'s language effect, which hands a REQUEST here and decides nothing else.
 *
 * ⚠ **English goes through this path too.** The declaration's English is the boot resource and the
 * last-resort fallback, not the final word — routing `en` through the same fetch-and-add is what
 * lets an English copy edit in SahajCloud reach a live widget with no deploy of this repo.
 */
export async function applyLocale(requested: string | null | undefined, offered: string[]) {
  const preferred = preferredLocale(requested, offered)
  // Claimed BEFORE the first await, so the ordering this establishes is call order, not
  // settle order. A request that is no longer the newest one applies nothing at all.
  const request = ++generation

  try {
    // A cached bundle applies synchronously, with no await between the read and the change — the
    // case the boot warm-up (`api.warmTranslations`) exists to create: a `?locale=fr` page that
    // fetched French beside `clients/me` reaches this line with the bundle already cached, and
    // never paints an English frame.
    const cached = queryClient.getQueryData<TranslationTree>(translationsQuery(preferred).queryKey)

    if (cached) return void applyBundle(preferred, cached)

    const bundle = await queryClient.ensureQueryData(translationsQuery(preferred))

    if (request !== generation) return

    applyBundle(preferred, bundle)
  } catch (error) {
    // A language nobody can read is worse than the wrong language. English is always present as a
    // bundled resource, so this branch always has somewhere to land.
    reportInternalError(error, `translations (${preferred})`)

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
