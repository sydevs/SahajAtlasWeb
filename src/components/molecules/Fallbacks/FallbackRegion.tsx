import type { ReactNode } from 'react'

import { useEffect, useRef } from 'react'

/**
 * The wrapper every fallback surface renders into. It is a focusable region, named by
 * its own message.
 *
 * It takes focus on mount. This keeps a keyboard user inside the widget. When a
 * boundary trips mid-session, focus was on the card or link just activated. That
 * element has now unmounted, so focus falls to `<body>`. Without this, the next Tab
 * would start at the top of the HOST page. Focusing here also announces the message. A
 * live region does not announce reliably here, because these fallbacks mount already
 * holding their text, and a live region only announces content that changes *after* it
 * exists.
 *
 * This steals focus only from `<body>`, or from nothing. A background refetch can
 * throw while the viewer is typing in the host page's own form. Moving their caret
 * then would be far worse than a missed announcement. This costs nothing for the case
 * this exists for, where an unmounted card leaves focus at `<body>` anyway.
 */
export function FallbackRegion({
  message,
  className,
  children,
}: {
  message: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    const active = node?.ownerDocument.activeElement

    // `preventScroll` stops the browser scrolling every scrollable ancestor,
    // including the HOST document, to bring the widget into view. Without it, a
    // boot failure on a page where the widget sits below the fold would yank the
    // visitor's page down to it, uninvited.
    if (node && (!active || active === node.ownerDocument.body)) node.focus({ preventScroll: true })
  }, [])

  // `role="group"`: without this role, browsers ignore `aria-label` on the
  // generic role. So the name set here would never announce when focus lands.
  //
  // `outline-none`: the focus above is a screen-reader affordance, not an
  // interactive one. Without this, the focus ring drew a box around the whole
  // panel the moment it mounted, which reads as a selected element rather than
  // an announcement. Suppressing it is safe: `tabIndex={-1}` makes this
  // unreachable by Tab, so no keyboard user can land here and lose an
  // indicator.
  return (
    <div
      ref={ref}
      aria-label={message}
      className={`outline-none ${className ?? ''}`}
      role="group"
      tabIndex={-1}
    >
      {children}
    </div>
  )
}

/**
 * Centres a short fallback body, but only within the space the viewer can actually
 * see.
 *
 * `DrawerBody` fills a bottom sheet set to `h-dvh` (vaul computes its snap translates
 * from the window height). The mobile snap view shows only its top, the open snap's height.
 * So a plain `justify-center` would place content at roughly `1.5 × viewport − open snap`
 * from the top — measured at 643px in a 667px viewport with a 300px open snap, off screen.
 * That is why these states were invisible on every phone.
 *
 * Two parts do the work here, and both matter:
 *
 *  - `max-h` reads `--sy-sheet-top`, the sheet's live top edge. DrawerStack mirrors
 *    this value every frame, so the box cannot extend far past the fold. The `0px`
 *    fallback resolves to the full height, which is right in the inline column, where the
 *    body already IS the visible area. It still over-measures by the header's height — the
 *    box starts below the header, not at the sheet's edge — which is why the second part
 *    matters.
 *  - **Auto margins, not `justify-center`.** Auto margins centre content when there is
 *    slack, and collapse to nothing when there is not. So tall content starts at the
 *    top and scrolls inside the body instead. `justify-center` would instead clip the
 *    overflowing TOP, hiding the sentence and leaving only the buttons. That is the
 *    failure mode this fix avoids.
 *
 * ⚠ **At ≥lg all four classes are inert, and leaving them is what keeps the phone fix.**
 * The floating panel is as tall as its view, so `h-full` takes the body's own content
 * height, the `0px` `max-h` fallback never binds, and both auto margins collapse. Measured
 * at 1280×800: a 768px panel centring at 304.5px margins became a 159px panel at 0.
 */
export const CENTERED_BODY =
  'flex h-full max-h-[calc(var(--sy-frame-h)_-_var(--sy-sheet-top,0px))] flex-col items-center px-gutter py-6 text-center [&>:first-child]:mt-auto [&>:last-child]:mb-auto'

/**
 * The other posture: top-left, with no centring at all.
 *
 * Used for the **list views** (Countries, Region, Online, Search). There, the fallback
 * replaces a list — content that starts at the top-left of the body. Centring it would
 * move the sentence away from where the reader's eye already is, and would make the
 * drawer look like a different kind of screen. This posture also needs no `max-h`
 * guard: content that starts at the top is on screen by construction. That is exactly
 * what `CENTERED_BODY` has to work to achieve. Nor does it fill the body: it shares the body
 * with what follows it (the location prompt), and a floating panel sized to its content would
 * push that out of view.
 */
export const START_BODY = 'flex flex-col items-start px-gutter py-6 text-start'

/** Which posture a surface renders in — see `CENTERED_BODY` / `START_BODY`. */
export type FallbackAlign = 'center' | 'start'
