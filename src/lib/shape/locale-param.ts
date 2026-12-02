/**
 * The widget's language, as a link on the host page's own URL names it.
 *
 * `?locale=` is read, never written: i18next's detector reads it (`lookupQuerystring` in
 * `config/i18n-options.ts`), and `docs/embedding.md` documents it to integrators. There is no
 * picker, so the widget never has a choice of its own to publish — the parameter is a host's or a
 * sharer's statement. `hrefFor` and `pathHrefFor` preserve parameters they do not own, so it
 * survives every in-widget navigation and rides along in anything the visitor copies.
 *
 * ⚠ `feedback-param.ts` (#164) is the other top-level name the widget knows besides `atlas`: read
 * once on arrival and then REMOVED. `docs/embedding.md` documents the two separately.
 *
 * ⚠ **Imports nothing from `config/`, and `pageLocaleOverride` takes the supported set as an
 * argument for that reason.** `config/i18n-options.ts` imports `LOCALE_PARAM` from here, so
 * reaching back for `supportedLanguages` would close a cycle — and one that typecheck cannot
 * see: it would surface as a TDZ `ReferenceError` at boot, and only in whichever load order the
 * bundler happened to pick. Every other module in `lib/shape` is pure for the same reason.
 */

/**
 * The parameter name, defined once.
 *
 * `i18n-options.ts` imports it for `lookupQuerystring`, and `pageLocaleOverride` reads it here, so
 * the two readers cannot drift into a parameter only one of them honours.
 */
export const LOCALE_PARAM = 'locale'

/**
 * The language the PAGE URL asks for, if it names one this widget can actually render.
 *
 * `App` applies the `locale` given on the embed's script URL once at mount, over whatever
 * detection resolved. That is right for a host declaring the language of their page — and wrong
 * for a link that names a language, because opening it would silently revert to the host's.
 *
 * ⚠ **Resolvable, not merely present.** A junk `?locale=zz` falls back to English through
 * `preferredLocale`, so treating its mere presence as a choice would suppress the host's own
 * `locale=fr` in favour of English — a worse answer than either party asked for. Regional tags
 * resolve by base tag the same way i18next does (`de-DE` → `de`), so a link that survives a
 * round trip through a browser's language list still counts.
 *
 * ⚠ **This is the second answer to "does this tag resolve against the offered set."**
 * `preferredLocale` (`config/i18n-options.ts`) is the first, and the two cannot share code: the
 * module docblock above explains why nothing in `lib/shape` may import from `config/`. They must
 * therefore be kept in agreement by hand, and a case-sensitive match here was the one place they
 * had drifted — `preferredLocale` case-folds, so `?locale=PT-br` resolved there and missed here.
 * A miss is not a fall back to English: it hands the decision to `defaultLocale`, so the host's
 * language would have beaten the page URL's. Case-fold both sides of every comparison below.
 */
export function pageLocaleOverride(
  search: string,
  supported: readonly string[],
): string | undefined {
  const raw = new URLSearchParams(search).get(LOCALE_PARAM)?.trim().toLowerCase()

  if (!raw) return undefined

  const base = raw.split('-')[0]

  return supported.find((code) => {
    const offered = code.toLowerCase()

    return offered === raw || offered.split('-')[0] === base
  })
}
