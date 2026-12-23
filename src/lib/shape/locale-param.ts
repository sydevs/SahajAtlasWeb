/**
 * The widget's language, as a link on the host page's own URL names it.
 *
 * `?locale=` is read, never written: i18next's detector reads it (`lookupQuerystring` in
 * `config/i18n-options.ts`), and a visitor's pick in `LanguageMenu` lasts the page load, so the
 * widget never publishes a choice of its own — the parameter is a host's or a sharer's statement. `hrefFor` and `pathHrefFor`
 * preserve parameters they do not own, so it survives every in-widget navigation and rides along
 * in anything the visitor copies.
 *
 * ⚠ `feedback-param.ts` (#164) is the other top-level name the widget knows besides `atlas`: read
 * once on arrival and then REMOVED. `docs/embedding.md` documents the two separately.
 */

/**
 * The parameter name, defined once. `i18n-options.ts` imports it for `lookupQuerystring`, and
 * `pageLocaleOverride` reads it here, so the two readers cannot drift into a parameter only one of
 * them honours.
 *
 * ⚠ **That import is why this module takes nothing from `config/`, and why `pageLocaleOverride`
 * takes the supported set as an argument.** Reaching back for `supportedLanguages` would close a
 * cycle typecheck cannot see: it would surface as a TDZ `ReferenceError` at boot, and only in
 * whichever load order the bundler happened to pick.
 */
export const LOCALE_PARAM = 'locale'

/**
 * The language the PAGE URL asks for, if it names one this widget can actually render.
 *
 * ⚠ **Resolvable, not merely present.** A junk `?locale=zz` falls back to English through
 * `preferredLocale`, so treating its mere presence as a choice would suppress the host's own
 * page's language. Regional tags resolve by base tag the same way i18next does (`de-DE` → `de`).
 *
 * ⚠ **`preferredLocale` (`config/i18n-options.ts`) is the first answer to the same question**, and
 * cannot share code with this one — nothing here imports from `config/`, as above. They are kept
 * in agreement by hand and had drifted on case alone: a miss here is not a fall back to English
 * but a handover to detection, so the page's language won. Case-fold both sides below.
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
