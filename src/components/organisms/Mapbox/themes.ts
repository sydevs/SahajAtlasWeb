import { BAND, BANDED } from './geocoder-list'

import { FONT_FAMILY } from '@/styles/fonts'

// This themes the Mapbox Search JS Geocoder (used by MapSearch) to match the
// rest of the widget. It reads the project's brand CSS tokens instead of
// hardcoded colors, so the input and its suggestion dropdown follow
// light/dark mode and the tenant palette. Colors map to the same tokens
// Tailwind uses: the neutral ramp (`--gray-*`, dark-adaptive), the surface
// (`--background`), and the brand accent (`--primary-9`). The input border
// matches our form inputs (`gray-7`), with their 8px corner.
// The geocoder styles itself with its own CSS-in-JS, so it cannot inherit
// our `font-sans`. The stack is restated here and built from FONT_FAMILY,
// so a rename of the self-hosted face cannot leave this one input in the
// fallback system sans (#91).
export const controlTheme = {
  variables: {
    fontFamily: `${FONT_FAMILY}, ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"`,
    // This is the base font size for the input and suggestions. Spacing
    // derives from it. It stays small, so the "Search for events near…"
    // placeholder is not truncated.
    unit: '14px',
    fontWeight: '400',
    padding: '1em',
    colorText: 'var(--gray-12)',
    colorSecondary: 'var(--gray-11)',
    colorBackground: 'hsl(var(--background))',
    colorBackgroundHover: 'var(--gray-3)',
    colorBackgroundActive: 'var(--gray-4)',
    colorPrimary: 'hsl(var(--primary-9))',
    border: '1px solid var(--gray-7)',
    borderRadius: 'var(--radius-lg, 8px)',
    boxShadow: 'none',
    // ⚠ Tailwind's spacing step, the `--spacing` in `styles/globals.css`. The geocoder declares
    // its own `--spacing` (0.75em) on its box, the variable every spacing utility reads, so a
    // class reaching into it from `MapSearch` (`min-h-11`, `pe-3`) measured three times over: the
    // touch field drew 132px tall. Only geocoder parts we never render read it themselves.
    spacing: '4px',
  },
  // The geocoder hardcodes what its variables don't reach. Typed text is 75% black in both
  // themes, so `colorText` never touches it and it vanishes on a dark panel. Its focus states are
  // a dotted border and a grey box. And its placeholder is 37% black, about 2.6:1 on white. These
  // restate them in the panel's tokens, the field with `focus-outline`'s drawing. Its clear
  // button takes the outline and the tap area from `MapSearch`'s wrapper.
  cssText: `
    .Input, .Input:focus { color: var(--gray-12); caret-color: var(--gray-12); }
    .Input:focus { border: 0; }
    .Input::placeholder { color: var(--gray-11); opacity: 1; }
    .Geocoder:has(.Input:focus-visible) {
      outline: 2px solid var(--color-focus);
      outline-offset: -2px;
      box-shadow: inset 0 0 0 4px hsl(var(--background));
    }
    .ClearBtn:focus { border: 0; border-radius: 9999px; }
    .Results {
      min-width: var(--sy-results-w, 0);
      border-radius: 8px;
      overflow: hidden;
      /* The list sits 1px inside the field. The ring closes that gap, so no row shows past it. */
      box-shadow: 0 0 0 1px hsl(var(--background)), 0 8px 24px rgb(0 0 0 / 0.16);
    }
    /* A row headed by \`MapSearch\`'s band gives it a line of its own, flush with the list's top. */
    .Suggestion[${BANDED}] { flex-wrap: wrap; padding-top: 0; }
    /* The band reaches past the row's own padding to the list's edges. \`--padding\` is the row's,
       so it takes no font size of its own: the variable is an em, read where it is used. */
    .Suggestion[${BANDED}] > [${BAND}] {
      flex: none;
      width: calc(100% + var(--padding) * 2);
      margin: 0 calc(var(--padding) * -1) var(--padding);
      padding: 10px var(--padding);
      border-bottom: 1px solid var(--gray-6);
      background-color: var(--gray-2);
      color: var(--gray-11);
      line-height: 1.3;
      cursor: default;
    }
    .Suggestion[${BANDED}] > [${BAND}='mid'] { border-top: 1px solid var(--gray-6); }
  `,
}

/**
 * A field inside a form, whose suggestions open in the page under it and push the fields after
 * it down. Floating, a list low in the panel was cut off by the panel's scrolling body. It keeps
 * the floating list's look but its shadow, which lifts a layer over the page and this list is
 * not one: the 9px gap and 1px inset are where the floating list sits. Hidden, it must also take
 * no room, so it is removed rather than only made invisible.
 */
export const inlineControlTheme = {
  ...controlTheme,
  cssText: `${controlTheme.cssText}
    .Results { position: static; width: auto; margin: 9px 1px 0; box-shadow: none; }
    .Results[aria-hidden=true] { display: none; }
  `,
}
