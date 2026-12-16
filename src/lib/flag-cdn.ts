/**
 * The base URL `react-circle-flags` builds a flag's `src` from, instead of its default
 * `react-circle-flags.pages.dev`, a host nobody here controls (the takeover class #283 closed).
 * The SVGs ship in our own build output under `/flags/` (`scripts/circle-flags.mjs`).
 *
 * ⚠ **Absolute, resolved against `import.meta.url`.** A bare `/flags/` in an `<img>` inside the
 * shadow root resolves against the HOST page and 404s on every embed, the same trap
 * `src/styles/fonts.ts` documents for fonts.
 *
 * ⚠ **`@vite-ignore` keeps it a runtime resolution everywhere.** Without it Ladle's dev server,
 * rooted elsewhere, rewrote the literal to `/@fs/flags` and no flag loaded.
 */
export const FLAG_CDN_URL = new URL(/* @vite-ignore */ '/flags/', import.meta.url).href
