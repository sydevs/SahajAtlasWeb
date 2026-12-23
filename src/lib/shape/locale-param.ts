/**
 * The widget's language, as a link on the host page's own URL names it.
 *
 * `?locale=` is read, never written: i18next's detector reads it (`lookupQuerystring` in
 * `config/i18n-options.ts`), and a visitor's pick in `LanguageMenu` lasts the page load, so the
 * parameter is always a host's or a sharer's statement. `hrefFor` and `pathHrefFor` preserve
 * parameters they do not own, so it survives every in-widget navigation and rides along in
 * anything the visitor copies.
 *
 * ⚠ `feedback-param.ts` (#164) is the other top-level name the widget knows besides `atlas`: read
 * once on arrival and then REMOVED. `docs/embedding.md` documents the two separately.
 */

/**
 * The parameter name, defined once: `i18n-options.ts` reads it for `lookupQuerystring` and
 * `config/locale.ts` for the language request, so the two cannot drift apart.
 *
 * ⚠ **That import is why this module takes nothing from `config/`.** Reaching back would close a
 * cycle typecheck cannot see: a TDZ `ReferenceError` at boot, in whichever load order the bundler
 * happened to pick.
 */
export const LOCALE_PARAM = 'locale'
