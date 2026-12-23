import type { TranslationTree } from '@/types'

import i18n from './i18n'
import {
  hostHtmlLangDetector,
  listedChoice,
  listedLocales,
  localeList,
  matchLocale,
  preferredLocale,
} from './i18n-options'
import { translationsQuery } from './api/fetch'
import { queryClient } from './query-client'

import { LOCALE_PARAM, pageLocaleOverride } from '@/lib/shape/locale-param'
import { reportInternalError } from '@/lib/report'

/**
 * The locale the boot warm-up fetches, whose whole job is to AGREE with what `applyLocale` asks for
 * a beat later: a warm-up that fills a different query key pays for a request nobody reads, and the
 * visible flip #168 measured happens anyway. `i18n.language` alone does not agree — that is the raw
 * detected tag, while `AppShell` resolves it through `preferredLocale`.
 *
 * ⚠ **`availableLocales` has not arrived yet** — it is the other half of the same warm-up — so this
 * cannot run `preferredLocale`'s narrowing, which takes the offered set. A host's `locale` list is
 * resolved by `listedChoice` against the list itself, as `AppShell` resolves it against the
 * published part of it. A `?locale=` the choice lands on is warmed VERBATIM, since a link carrying
 * it is built from the offered set and step 1 takes an exact match; everything else is base-tagged,
 * resolving through step 2 (`de-DE` → `de`).
 */
export function bootLocale(search: string, hostLocale?: string | null): string {
  const list = localeList(hostLocale)
  const fromPage = new URLSearchParams(search).get(LOCALE_PARAM)?.trim()

  const choice = list.length
    ? (listedChoice(list, fromPage, hostHtmlLangDetector.lookup()) ?? list[0])
    : fromPage || i18n.language

  return choice.toLowerCase() === fromPage?.toLowerCase() ? choice : choice.split('-')[0]
}

/**
 * What `AppShell` asks `applyLocale` for. Without a host `locale`, a page `?locale=` naming a
 * PUBLISHED language wins (`pageLocaleOverride`: a junk `?locale=zz` must not suppress the page's
 * own language), then detection. With one, which may list several, only listed languages the
 * operator published count: a visitor's pick, then `listedChoice`. Before `sy-atlas-config` lands
 * nothing is published but English, so the first listed is asked for and `preferredLocale` narrows.
 */
export function requestedLocale(args: {
  hostLocale: string | null | undefined
  search: string
  offered: string[]
  picked: string | null
  htmlLang: string | null | undefined
  detected: string
}): string {
  const list = localeList(args.hostLocale)

  if (!list.length) return pageLocaleOverride(args.search, args.offered) ?? args.detected

  const listed = listedLocales(list, args.offered)
  const fromPage = new URLSearchParams(args.search).get(LOCALE_PARAM)

  return (
    matchLocale(args.picked, listed) ?? listedChoice(listed, fromPage, args.htmlLang) ?? list[0]
  )
}

/**
 * ⚠ **One writer is not the same as one call at a time**, which is what this counter is for.
 * `AppShell`'s effect runs twice by design — once before `sy-atlas-config` lands, with
 * `useAvailableLocales()` answering `['en']`, then again on the real set — so without it whichever
 * request settles LAST wins, pinning a `?locale=fr` page to English (#168 through one function).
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
