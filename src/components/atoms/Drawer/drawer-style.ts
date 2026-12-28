import { tv } from '@/styles/tv'

// The drawer's geometry, apart from vaul, so the boot panel (`views/BootFallback`) can stand
// exactly where the drawer will open before the interface's code, vaul included, has arrived.
// Marks a band hosting a `SearchField`: the suggestion list runs from the field to the band's
// end (`MapSearch` measures it), since a dropdown narrower than the band left the list's counts
// peeking out beside it. This belongs to the bands rather than the views that mount a field,
// which drifted: the error chrome mounts a live field (`views/fallbacks.tsx`).
export const RESULTS_BAND = 'sy-results-band'

// The scroll padding a body needs beside a `sticky` footer, so focus never parks a field behind
// the bar: the footer's published height (#326). The sheet's own padding already ends the body
// where the visible sheet ends, at every stop.
export const STICKY_FOOTER_CLEARANCE = 'scroll-pb-[var(--sy-footer-h,0px)]'

export const drawer = tv({
  slots: {
    // ⚠ Clip, never hidden — `components/AGENTS.md` carries why (#326). The panel's own
    // overflow is vaul's `::after` filler, which no view creates and none can decline, so
    // this one belongs on the atom. Measured at 390×844: `scrollTop: 762` before it.
    content:
      'pointer-events-auto fixed z-40 flex flex-col overflow-clip bg-background text-foreground shadow-2xl outline-none',
    // Capped at `--sy-content-max` (512px) and centred, so a wide surface such as a large-mobile
    // sheet reads as a column rather than stretching edge to edge. ⚠ The wider gap and bottom
    // padding on a touch screen are the 44px tap floor, not spacing taste (#432): at the 8px gap
    // two 32px controls' invisible areas overlapped, and every control but the last measured 40px.
    header: `${RESULTS_BAND} mx-auto flex w-full max-w-[var(--sy-content-max,512px)] shrink-0 items-center gap-2 px-gutter pt-4 pb-2 pointer-coarse:gap-3 pointer-coarse:pb-3`,
    // A second fixed band under the header, for controls acting on the content below
    // (SearchView's Filters and Sort); outside the body, so a long list scrolls under it.
    toolbar: 'mx-auto w-full max-w-[var(--sy-content-max,512px)] shrink-0',
    // `overscroll-y-none` stops a list's scroll, flung to its end, chaining into Safari's page
    // pull; `useSheetDragClaim` handles the slow drag that starts at the top. ⚠ A `sticky`
    // footer's clearance is a trailing spacer, never this slot's own `pb-*`, which tailwind-merge
    // drops for any caller shorthand — and a pseudo-element, so `[&>:last-child]` still matches.
    body: "mx-auto min-h-0 w-full max-w-[var(--sy-content-max,512px)] flex-1 overflow-x-hidden overflow-y-auto overscroll-y-none after:block after:h-[calc(var(--sy-footer-h,0px)+var(--sy-float-h,0px))] after:shrink-0 after:content-['']",
    footer:
      'mx-auto mt-auto w-full max-w-[var(--sy-content-max,512px)] shrink-0 border-t border-gray-4',
    // This themes the vaul drag handle. Its vendored CSS hardcodes a light
    // grey. This gives the handle breathing room from the sheet's rounded top
    // edge, but keeps it close to the header below. It also adds a grab
    // cursor, so the drag affordance reads on pointer devices.
    handle: 'mt-2.5 mb-1 cursor-grab !bg-gray-7 active:cursor-grabbing',
  },
  variants: {
    // TODO(rtl, #52 WS8): what is left is vaul's own `direction` prop, physically left or right,
    // driving both the drag axis and the enter animation — these inset classes cannot fix it
    // alone. DrawerStack picks the direction, so the flip belongs there, here, and with the map's
    // physically `top-right` corner (`organisms/Mapbox/MapCorner.tsx`), once an RTL locale ships.
    /** The edge the drawer opens from: `left` is the fixed panel of a wide screen, `bottom` the phone sheet. */
    direction: {
      // **The `384px` in both variants below is paired with `DRAWER_W_PX` in
      // `hooks/use-map-controller-mapbox.tsx`**, which becomes the map's left camera padding.
      // Tailwind needs a literal and cannot read the constant, so changing this width means
      // changing that one in the same edit, or the map keeps framing around the old one.
      left: {
        // The left inset is a sideways phone's notch (`viewport-fit=cover` runs the page under
        // it), so the panel widens by it and its content keeps the full width clear. Floating
        // (≥lg) it is as tall as its view, and full height while the place search is being typed
        // in — its suggestions clip — keyed on typing, not on a list Mapbox reopens per response.
        content:
          'inset-y-0 left-0 w-[calc(var(--sy-drawer-w,384px)+env(safe-area-inset-left,0px))] max-w-[calc(100%-32px)] rounded-none border border-divider ps-[env(safe-area-inset-left,0px)] lg:top-4 lg:bottom-auto lg:left-4 lg:max-h-[calc(var(--sy-frame-h)-32px)] lg:rounded-2xl lg:has-[[role=search]:focus-within_input:not(:placeholder-shown)]:h-[calc(var(--sy-frame-h)-32px)]',
      },
      right: {
        content:
          'inset-y-0 right-0 w-[var(--sy-drawer-w,384px)] max-w-[calc(100%-32px)] rounded-none border border-divider lg:inset-y-4 lg:right-4 lg:rounded-2xl',
      },
      // Snap-point sheets must be the full viewport height — vaul computes its snap translate
      // from the window height, so a content-sized sheet gets pushed off screen. The bottom
      // padding is the part vaul translates out of sight: the sheet's live top (`--sy-sheet-top`)
      // and at least the 3% the 0.97 snap hides. A shorter pad left 242px of a list out of sight.
      bottom: {
        content:
          'inset-x-0 bottom-0 h-[var(--sy-frame-h)] rounded-t-2xl border-t border-divider pb-[max(calc(var(--sy-frame-h)*0.03),var(--sy-sheet-top,0px))]',
      },
      top: {
        content: 'inset-x-0 top-0 h-[var(--sy-frame-h)] rounded-b-2xl border-b border-divider',
      },
    },
    // How the panel relates to the page: a drawer over the map, or no drawer at all.
    mode: {
      /** Fixed to the viewport, anchored to the `direction` edge. This is the map layout. */
      anchored: {},
      /**
       * In the host page's flow, with no drawer at all: the inline embed's content column.
       * Nothing scrolls inside it, so the page grows to fit. The column lifts the bands' width
       * cap itself, through `--sy-content-max`.
       */
      // The first band drops its top padding, so whatever a view leads with starts level with
      // the map beside it: the column and the map's toolbar share the grid's rows
      // (`InlineColumns`).
      inline: {
        body: 'flex-none overflow-visible after:hidden first:pt-0',
        // A title naming the place the inline embed's page heading already names gives way to it.
        // `display: none` takes it out of the accessibility tree too, so this is the same tree as
        // not rendering it (`DrawerTitle`, `views/shared.tsx`). A band left holding nothing else
        // goes with it, so its padding does not push the search under it down.
        header: 'place-only-hidden first:pt-0 [&_[data-sy-place]]:hidden',
        toolbar: 'first:pt-0',
      },
    },
    /** Fills the whole frame, width and height, such as the calendar instead of the 384px left panel, so a month grid stays legible. */
    fill: { true: {}, false: {} },
  },
  compoundVariants: [
    // The bottom sheet shows a drag handle that already spaces the header
    // from the sheet's top edge. So this relaxes the header's top padding,
    // for a balanced handle-to-header gap.
    { direction: 'bottom', mode: 'anchored', class: { header: 'pt-2' } },
    // Fill, plus the anchored left panel: this fills the container, flush at
    // md and floating at lg, instead of the narrow left panel. `!important`
    // overrides the left variant's fixed width and edge insets.
    {
      direction: 'left',
      mode: 'anchored',
      fill: true,
      class: { content: '!inset-0 !w-auto !max-w-none lg:!inset-4' },
    },
  ],
  // eslint-disable-next-line no-restricted-syntax -- a recipe several components share has no signature of its own to hold a default
  defaultVariants: { direction: 'bottom', mode: 'anchored', fill: false },
})

/**
 * The `--initial-transform` vaul starts a panel from (vendored in `styles/vaul.css`): its offset
 * along its axis, as a length or a share of its own size. A snap point in px leaves that much of
 * the panel showing; a fraction leaves that share; no snap point means fully open.
 */
export function inPlaceTransform(point: number | string | null | undefined): string {
  if (typeof point === 'string') return `calc(100% - ${point})`
  if (typeof point === 'number') return `${(1 - point) * 100}%`

  return '0px'
}
