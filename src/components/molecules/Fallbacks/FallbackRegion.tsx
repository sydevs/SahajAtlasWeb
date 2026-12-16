import type { ReactNode } from 'react'

import { useEffect, useRef } from 'react'

/**
 * The wrapper every fallback surface renders into: a focusable region, named by its own message.
 *
 * It takes focus on mount, which keeps a keyboard user inside the widget — when a boundary trips
 * mid-session the card or link just activated has unmounted, so focus falls to `<body>` and the
 * next Tab would start at the top of the HOST page. It also announces the message, where a live
 * region would not: these fallbacks mount already holding their text.
 *
 * It steals focus only from `<body>`, or from nothing: a background refetch can throw while the
 * viewer is typing in the host page's own form, and moving their caret would be far worse than a
 * missed announcement.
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

  // `role="group"`: browsers ignore `aria-label` on the generic role, so the name set here would
  // never announce when focus lands. `outline-none`: the focus above is a screen-reader
  // affordance, not an interactive one, and the ring drew a box around the whole panel the moment
  // it mounted. Suppressing it is safe — `tabIndex={-1}` keeps this unreachable by Tab.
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
 * Centres a short fallback body, but only within the space the viewer can actually see.
 * `DrawerBody` fills a bottom sheet set to `h-dvh` (vaul computes its snap translates from the
 * window height) while the mobile snap view shows only its top, so a plain `justify-center` put
 * content at `1.5 × viewport − open snap` from the top: 643px in a 667px viewport, 300px snap.
 */

/**
 * `max-h` reads `--sy-sheet-top`, the sheet's live top edge, mirrored every frame by DrawerStack;
 * its `0px` fallback resolves to the full height, right in the inline column where the body
 * already IS the visible area. **Auto margins, not `justify-center`**: they collapse when there is
 * no slack, so tall content starts at the top and scrolls rather than having its TOP clipped.
 *
 * ⚠ **At ≥lg all four classes are inert, and leaving them is what keeps the phone fix.** The
 * floating panel is as tall as its view, so `h-full` takes the body's own content height, the
 * `0px` `max-h` fallback never binds, and both auto margins collapse. Measured at 1280×800: a
 * 768px panel centring at 304.5px margins became a 159px panel at 0.
 */
export const CENTERED_BODY =
  'flex h-full max-h-[calc(var(--sy-frame-h)_-_var(--sy-sheet-top,0px))] flex-col items-center px-gutter py-6 text-center [&>:first-child]:mt-auto [&>:last-child]:mb-auto'

/**
 * The other posture: top-left, with no centring at all.
 *
 * Used for the **list views** (Countries, Region, Online, Search), where the fallback replaces a
 * list — content that starts at the top-left of the body. Centring it would move the sentence away
 * from where the reader's eye already is. It needs no `max-h` guard either: content that starts at
 * the top is on screen by construction, which is what `CENTERED_BODY` has to work to achieve. Nor
 * does it fill the body — it shares it with the location prompt that follows, and a floating panel
 * sized to its content would push that out of view.
 */
export const START_BODY = 'flex flex-col items-start px-gutter py-6 text-start'

/** Which posture a surface renders in — see `CENTERED_BODY` / `START_BODY`. */
export type FallbackAlign = 'center' | 'start'
