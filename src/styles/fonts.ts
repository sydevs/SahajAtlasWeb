import cyrillic from '@fontsource-variable/raleway/files/raleway-cyrillic-wght-normal.woff2?url'
import latinExt from '@fontsource-variable/rethink-sans/files/rethink-sans-latin-ext-wght-normal.woff2?url'
import latin from '@fontsource-variable/rethink-sans/files/rethink-sans-latin-wght-normal.woff2?url'

/**
 * Rethink Sans, self-hosted — with Raleway retained for Cyrillic (issue #91).
 *
 * Replaces a runtime `@import` of fonts.googleapis.com that sat inside the stylesheet
 * the widget ships. That disclosed every visitor's IP to a third party
 * with no consent — the exposure LG München I ruled on in 3 O 17493/20 — and forced
 * every embedding host to allow fonts.googleapis.com (style-src) and fonts.gstatic.com
 * (font-src) in its CSP. Both requirements are gone. A host now allows OUR origin for `font-src`,
 * which it is already fetching the widget itself from.
 *
 * ── Why this is TypeScript and not a `@font-face` block in globals.css ──
 *
 * A `url()` inside our CSS is useless for the embed case. The built sheet is adopted
 * into the widget's shadow root and appended to no `<head>` at all (#236), but a
 * relative `url()` in it still resolves against the DOCUMENT's base URL — the host
 * page's. `/assets/raleway…` would resolve to wordpress-site.example/assets/raleway…
 * and 404 on every embed.
 *
 * There is no build-time answer to that (the deploy origin is not known to a stylesheet)
 * but there is a runtime one: `import.meta.url` is this chunk's own URL, so resolving
 * the asset path against it always lands on the origin the widget was served from —
 * dev server, `pnpm preview`, a Cloudflare preview deploy or production, with nothing
 * to configure and nothing to keep in sync. The faces are then registered in a <style>
 * of their own, in `document.head` — the one sheet this repo really does append there,
 * because a `@font-face` declared inside a shadow root is never applied
 * (`src/styles/sheet.ts`).
 *
 * The alternative was inlining the woff2 as base64 in the CSS, which needs no origin at
 * all. Measured, it cost +216 KB gzipped on the eager payload — the font bytes do not
 * compress (they are already woff2) and the injector emits the whole stylesheet TWICE
 * into the shared App chunk, once per build entry. Against an eager payload the
 * release review already calls 3–5× too big for a third-party embed, that was the wrong
 * trade for a file the browser can cache separately, immutably (the URL is hashed), and
 * fetch only the subsets it actually renders.
 *
 * Cross-origin font fetches are always CORS-mode, so the origin must send
 * `Access-Control-Allow-Origin`. `public/_headers` sets it site-wide rather than leaving us
 * on a platform default, and the default genuinely differs: Pages supplies it on every
 * static asset, Workers static assets supply none. If it were ever missing the text falls
 * back to the system sans stack — degraded, never blank.
 *
 * ── What ships ──
 *
 * One variable face per subset, limited to what the offered languages need — latin,
 * latin-ext (cs/hu diacritics) and cyrillic (ru/uk). Cyrillic-ext and vietnamese are
 * dropped. NORMAL ONLY: italic would double the download for the one `<em>` a CMS
 * author can put in an event description, so those render as synthetic oblique.
 *
 * ⚠ **That set is no longer this repo's to read.** It came from the `public/locales/`
 * directory listing until #198, so a new language and its subset arrived in the same
 * commit. The offered languages now come from `sy-atlas-config.availableLocales` at
 * runtime, so publishing a Greek or Hebrew locale in SahajCloud would render here in
 * the visitor's system sans, with nothing in this repo failing. Adding a script to the
 * CMS means adding its subset here, in the same breath.
 *
 * ⚠ TWO typefaces, under ONE family name, split by `unicode-range`. Rethink Sans has
 * no Cyrillic subset — the package ships latin and latin-ext only — and the widget
 * ships `ru` and `uk`. Rather than drop those two locales to the visitor's system
 * sans, Raleway's Cyrillic face is kept and claims the Cyrillic range. The browser
 * then resolves per codepoint, which is the mechanism `unicode-range` exists for, and
 * the two faces cannot meet inside a word: no script is served by both.
 *
 * ⚠ Hence `weight` is PER SUBSET rather than one constant. Rethink Sans's variable
 * axis is `400 800`. Raleway's is `100 900`. Declaring a range the file does not have
 * makes the browser synthesise the weight instead of interpolating the axis.
 *
 * The family is 'Atlas Rethink Sans', not 'Rethink Sans', because @font-face is
 * document-global and ours is registered last: the plain name would override the face
 * on a host page that self-hosts the same typeface. `--font-sans` in globals.css's
 * `@theme` matches. Unicode ranges are Google's own subset definitions,
 * copied from each package's `wght.css` — re-copy them when bumping either.
 */
/**
 * The face's family name. Exported because it is referenced from more than one place —
 * `--font-sans` in globals.css's `@theme` and the Mapbox geocoder's own theme
 * (`src/components/organisms/Mapbox/themes.ts`), which builds its font stack from CSS-in-JS
 * we do not control and so cannot inherit ours. A renamed family that one of those misses
 * fails silently: the text just falls back to the system sans.
 */
export const FONT_FAMILY = 'Atlas Rethink Sans'

const SUBSETS = [
  {
    url: latin,
    weight: '400 800',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    url: latinExt,
    weight: '400 800',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  // Raleway, the one face not replaced — Rethink Sans has no Cyrillic (see above).
  { url: cyrillic, weight: '100 900', range: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116' },
]

const STYLE_ID = 'sahaj-atlas-fonts'

/**
 * The CSS this module puts into the host document.
 *
 * Pure, and exported for the unit lane, because this is the ONE stylesheet of ours the
 * build's scoping pass never sees — it is assembled at runtime, so nothing checks it the
 * way `scripts/assert-css-scoped.mjs` checks the rest. `@font-face` carries no selector
 * and cannot be scoped, so what has to be true instead is narrower: every block is an
 * `@font-face`, and every one names OUR family rather than a plain typeface name, which
 * would override that face on a host page self-hosting it. That holds for BOTH typefaces
 * here — the Cyrillic face must not be published as `Raleway` either. `fonts.test.ts`
 * asserts exactly that, so the one exemption from the invariant is mechanical too.
 */
export function fontFaceCss() {
  return SUBSETS.map(
    ({ url, weight, range }) => `@font-face{font-family:'${FONT_FAMILY}';font-style:normal;
font-display:swap;font-weight:${weight};
src:url(${new URL(url, import.meta.url).href}) format('woff2-variations');
unicode-range:${range}}`,
  ).join('\n')
}

/**
 * Registers the faces on the document. Idempotent (a second widget on the page, or a
 * remount, must not append a second copy) and a no-op without a DOM, so the node test
 * lane can import anything that pulls this in. Runs on import — this module is consumed
 * as a side-effect import beside `globals.css`, which is the thing it is part of.
 */
function installFonts() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return

  const style = document.createElement('style')

  style.id = STYLE_ID
  style.textContent = fontFaceCss()

  // @font-face is document-global: a family registered inside the shadow root is not
  // resolvable by the rules the host's document holds.
  // eslint-disable-next-line no-restricted-syntax -- the one sheet that belongs on the document
  document.head.appendChild(style)
}

installFonts()
