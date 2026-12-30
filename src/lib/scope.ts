/**
 * The class that marks the widget's own DOM (issue #91).
 *
 * `scripts/postcss-scope-widget.mjs` rewrites every emitted selector to sit under it, so it must be
 * on the theme root, which also carries the light/dark class and `dir` for the scoped variants:
 *
 *   • embedded  — the wrapper <div> in `src/Widget.tsx`
 *   • standalone — <html> in `index.html` (the theme root when no wrapper is adopted)
 *   • Storybook — the story wrapper <div>, set by the decorator in `.storybook/preview.tsx`
 *
 * Overlays portal to `getThemeRoot()` (`src/lib/overlay.ts`) so they land inside it. Keep in sync
 * with `WIDGET_SCOPE` in `scripts/postcss-scope-widget.mjs` (`scripts/postcss-scope-widget.test.ts`).
 */
export const WIDGET_SCOPE_CLASS = 'sy-atlas'
