import { getThemeRoot } from '@/hooks/use-theme'

// Where Radix overlays (Dialog, Select listbox) portal to: inside the theme root, so they inherit
// its brand CSS vars and light/dark class. Embedded, that is the LAYER, the wrapper's top-layer
// child (`publishLayer`). Standalone or in Ladle the root is <html>, which cannot take a <div>
// child, so this falls back to <body> — still inside the html-level theme class and vars.

/**
 * The embed's overlay layer: a `popover="manual"` element in the theme root, shown for as long as
 * the widget is mounted, so everything portaled into it draws in the browser's TOP LAYER.
 * ⚠ **No z-index can do this.** The widget sits in the host's stacking context, and an ancestor of
 * it that forms one (a z-indexed flex item, a transform) caps every z-index inside at its own
 * level, so a header outside that ancestor covers any dialog of ours. The top layer paints above
 * the whole document whatever the ancestors are. Without the Popover API (Safari before 17) the
 * attribute does nothing and the layer is a fixed box on a near-maximum z-index instead.
 */
let layer: HTMLElement | null = null

/**
 * Adopt the layer and lift it into the top layer, or release it with `null`. A ref callback: the
 * layer is a child of the theme root, so it is published before the root is, and before anything
 * reads `overlayContainer()` in a render body.
 */
export function publishLayer(element: HTMLElement | null): void {
  layer = element
  // Showing a popover twice throws, and React 19's StrictMode attaches a ref twice.
  if (element && 'showPopover' in element && !element.matches(':popover-open')) {
    element.showPopover()
  }
}

/**
 * The widget's FRAME: the element the fixed layer resolves against when the viewport does not —
 * the inline embed's expanded dialog (`InlineEmbedView`), whose `contain: layout` takes the
 * containing block. The one reference to it. ⚠ The inline map's box takes the containing block too
 * and is deliberately NOT published: a dialog opened beside it must not be confined to the map.
 */
let frame: HTMLElement | null = null

/**
 * Adopt (or release, with `null`) an element as the widget's frame and portal target.
 *
 * **Called during the layout phase, before the frame's children render**, which is the
 * whole timing constraint: `overlayContainer()` is read in a render body, so a target
 * published in a passive effect would arrive one commit too late and the first drawer would
 * portal itself outside the frame it is supposed to live in.
 */
export function setFrame(element: HTMLElement | null): void {
  frame = element
}

/**
 * The frame, when one is mounted and still in the document — otherwise `null`, meaning the
 * fixed layer resolves against the viewport.
 *
 * Exposed so a caller needing the frame's own box (vaul's snap measurement, the
 * `--sy-sheet-top` mirror, the widget's own width) reads the node we already track, instead of
 * `document.querySelector('[data-sy-frame]')` — that searches the HOST's document, where an
 * element of theirs carrying the attribute would win on document order and silently become the
 * box every sheet measures against.
 */
export function frameElement(): HTMLElement | null {
  // Guarded on `isConnected` rather than trusted: releasing is somebody else's ref detach, and a
  // stale detached node would silently swallow every portal in the app — and become a 0×0 box
  // for vaul to measure snap points against. `overlayContainer()` funnels through here so there
  // is one definition of "a live frame".
  return frame?.isConnected ? frame : null
}

/**
 * Is this document in a frame? A frame is a box its page cannot grow past, and the frame target
 * build is a documented delivery of its own (`docs/embedding.md`), so the answer decides both
 * what the inline embed may do to the host's height and whether a route is worth handing to
 * anybody.
 *
 * A cross-origin parent can refuse the comparison itself, and that is framed too.
 *
 * ⚠ `loader/index.ts` keeps its own copy: nothing may be imported across that seam
 * (`literals.ts`).
 */
export function framed(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

/**
 * The collision boundary a Radix popper needs to stay inside the frame (#169).
 *
 * ⚠ **Radix's popper defaults to an EMPTY boundary, which Floating UI reads as the viewport.** The
 * expanded map's dialog starts below the host's header, so a menu opened near its top sees free
 * window above its trigger, places itself under the header, and the frame's `overflow-clip` erases
 * it. `null` is filtered out by Radix, so with no frame this is today's behaviour exactly.
 *
 * **Spread it at every Radix popper surface**, which `overlay.popper.test.ts` pins as a closed list.
 * Floating UI surfaces (`atoms/Popover`, `use-popover`) need none of it: their own default is
 * `clippingAncestors`, which already respects the frame.
 */
export function frameCollision(): { collisionBoundary: HTMLElement | null } {
  return { collisionBoundary: frameElement() }
}

/**
 * The theme-scoped root, ignoring any frame.
 *
 * The frame itself has to portal somewhere, and that somewhere cannot be itself — so the
 * one caller that must not see the override reads this instead.
 */
export function widgetOverlayContainer(): HTMLElement | undefined {
  // No DOM (node test lane / SSR) → let the overlay fall back to its default.
  if (typeof document === 'undefined') return undefined

  const root = getThemeRoot()

  if (root === document.documentElement) return document.body

  return layer?.isConnected ? layer : root
}

/** A dialog or menu portaled here draws on `z-50`, above the drawers. */
export function overlayContainer(): HTMLElement | undefined {
  return frameElement() ?? widgetOverlayContainer()
}
