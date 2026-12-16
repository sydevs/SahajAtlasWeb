import tailwindcss from '@tailwindcss/postcss'

import scopeWidgetCss from './scripts/postcss-scope-widget.mjs'

// Plugin order matters: `scopeWidgetCss` runs last, so it sees the finished stylesheet —
// Tailwind's Preflight and utilities plus the third-party sheets Vite inlined for globals.css's
// `@import`s (mapbox-gl, vaul, Radix Colors) — and confines every rule to the widget's own DOM
// (issue #91; scripts/postcss-scope-widget.mjs holds the mechanism).
//
// ⚠ Keep Tailwind on the PostCSS entry point. `@tailwindcss/vite` generates outside the PostCSS
// chain, so `scopeWidgetCss` would stop seeing the utilities it exists to confine — and
// `assert:css` is a post-build gate, so the leak would reach `dist/` before anything complained.
//
// `autoprefixer` is gone: v4 prefixes through lightningcss.
export default {
  plugins: [tailwindcss(), scopeWidgetCss()],
}
