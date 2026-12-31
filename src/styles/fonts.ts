// `?url`, not inlined: measured, base64 in the CSS cost +216 KB gzipped on the eager payload —
// woff2 does not compress further, and the injector emits the whole stylesheet once per build
// entry. A hashed URL caches immutably instead, and a browser fetches only the subsets it renders.
// ⚠ Every package here is pinned to its 5.x line, and a 6.x bump is not a version bump. Fontsource
// 6 re-subsets each face and repeats `U+D, U+20, U+A0` in EVERY range, so a 6.x face declared below
// would claim the space character from the latin face and be fetched by every visitor, whatever
// script they read. Bump the four together, and re-derive every range below from the new `wght.css`.
import greek from '@fontsource-variable/manrope/files/manrope-greek-wght-normal.woff2?url'
import kannada from '@fontsource-variable/noto-sans-kannada/files/noto-sans-kannada-kannada-wght-normal.woff2?url'
import cyrillic from '@fontsource-variable/raleway/files/raleway-cyrillic-wght-normal.woff2?url'
import latinExt from '@fontsource-variable/rethink-sans/files/rethink-sans-latin-ext-wght-normal.woff2?url'
import latin from '@fontsource-variable/rethink-sans/files/rethink-sans-latin-wght-normal.woff2?url'

/**
 * Rethink Sans, self-hosted, with Raleway for Cyrillic, Manrope for Greek and Noto Sans Kannada for
 * Kannada — scripts Rethink Sans has no glyphs for (issues #91, #763). ⚠ Never go back to a
 * `fonts.googleapis.com` `@import`: it disclosed every visitor's IP to a third party with no
 * consent — the exposure LG München I ruled on in 3 O 17493/20 — and forced two origins into every
 * embedding host's CSP. A host now allows our own origin, which it fetches the widget from.
 */
/**
 * The face's family name — deliberately not the plain `'Rethink Sans'`, since `@font-face` is
 * document-global and ours registers last, so a plain name would override the face on a host page
 * that self-hosts the same typeface.
 *
 * Exported because more than one place references it: `--font-sans` in globals.css's `@theme` and
 * the Mapbox geocoder's own theme (`src/components/organisms/Mapbox/themes.ts`), which builds its
 * font stack from CSS-in-JS we do not control. A renamed family that one of those misses fails
 * silently: the text just falls back to the system sans.
 */
export const FONT_FAMILY = 'Atlas Rethink Sans'

// ⚠ ONE weight range for the whole family, inside every file's own axis rather than equal to it.
// Measured in Chromium: the Greek face declaring Manrope's own `200 800` beside the others made the
// family match NO face at all for latin text, so every visitor read the fallback sans. The widget
// asks for 400 to 700, so this range synthesises nothing and gives up nothing (#763).
const FONT_WEIGHT = '400 800'

// One variable face per subset, limited to the scripts the offered languages write — latin,
// latin-ext (cs/hu diacritics), cyrillic (ru/uk), greek (el) and kannada (kn); cyrillic-ext,
// greek-ext (polytonic) and vietnamese are dropped. NORMAL ONLY: italic would double the download
// for the one `<em>` a CMS author can write, so those render as synthetic oblique.

// ⚠ **Which languages are offered is no longer this repo's to read.** The list came from the
// `public/locales/` listing until #198, so a language and its subset arrived in one commit. It
// comes from `sy-atlas-config.availableLocales` at runtime now, so publishing a locale in a script
// no face below carries — Hebrew, Arabic, any CJK — renders in the visitor's system sans with
// nothing in this repo failing. Greek and Kannada were exactly that, live, until #763.
const SUBSETS = [
  {
    url: latin,
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    url: latinExt,
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  // ⚠ FOUR typefaces under ONE family name, split by `unicode-range`: Rethink Sans carries no
  // Cyrillic, Greek or Kannada, so Raleway, Manrope and Noto Sans Kannada each keep one script, and
  // no script is served by two, so two faces cannot meet inside a word. Each range is Google's own,
  // from that package's `wght.css`.
  { url: cyrillic, range: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116' },
  { url: greek, range: 'U+0370-0377,U+037A-037F,U+0384-038A,U+038C,U+038E-03A1,U+03A3-03FF' },
  // ⚠ Google's Kannada range also claims `U+200C-200D` and `U+20B9`; both are DROPPED here. The
  // latin and latin-ext faces claim them already and the LAST range wins, so keeping them would pull
  // this 88 KB face onto any page holding a zero-width joiner or a rupee sign. `fonts.test.ts` holds
  // every range disjoint from every other typeface's.
  {
    url: kannada,
    range:
      'U+0951-0952,U+0964-0965,U+0C80-0CF3,U+1CD0,U+1CD2-1CD3,U+1CDA,U+1CF2,U+1CF4,U+25CC,U+A830-A835',
  },
]

const STYLE_ID = 'sahaj-atlas-fonts'

/**
 * The CSS this module puts into the host document.
 *
 * Pure, and exported for the unit lane, because this is the ONE stylesheet of ours the build's
 * scoping pass never sees — it is assembled at runtime, so nothing checks it the way
 * `scripts/assert-css-scoped.mjs` checks the rest. `@font-face` carries no selector and cannot be
 * scoped, so what has to be true instead is narrower: every block is an `@font-face`, and every one
 * names OUR family rather than a plain typeface name, which would override that face on a host page
 * self-hosting it. That holds for EVERY typeface here — the Cyrillic face must not be published as
 * `Raleway` either, and `fonts.test.ts` asserts exactly that.
 */
export function fontFaceCss() {
  // A relative `url()` in our own CSS would resolve against the HOST document's base URL, and the
  // built sheet is adopted into a shadow root rather than a `<head>` (#236) — where a `@font-face`
  // is never applied anyway (`src/styles/sheet.ts`). So the faces are assembled against
  // `import.meta.url`: the origin the widget was served from, with nothing to keep in sync.
  return SUBSETS.map(
    ({ url, range }) => `@font-face{font-family:'${FONT_FAMILY}';font-style:normal;
font-display:swap;font-weight:${FONT_WEIGHT};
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

  document.head.appendChild(style)
}

installFonts()
