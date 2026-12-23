import { useEffect } from 'react'

import { RESULTS_BAND } from '@/components/atoms/Drawer/drawer-style'
import { ancestors } from '@/config/theme/host-background'

/**
 * Sticky parts of the inline column that still stick on a host page that traps `position: sticky`.
 *
 * A host that sets `overflow` on both `<html>` and `<body>` (wemeditate.com's `overflow-x: hidden`)
 * makes `<body>` a scroll container that never scrolls while the window does, so nothing inside it
 * sticks. Where that is so, each part is moved with `translate` to where sticking would put it.
 */

// A `sticky` utility in its classes, or the results band, which `sticky-search` (`globals.css`)
// makes sticky. Only those whose computed position is sticky move.
const STICKY = `[class*='sticky'], .${RESULTS_BAND}`

type Span = { top: number; bottom: number }

/** At the window's scroll offset `y`, a part is moved by `y - anchor`, held between `lo` and `hi`. */
export type StickyPath = { anchor: number; lo: number; hi: number }

/**
 * Where a sticky box is moved as the window scrolls, all in page coordinates. It keeps `insets`
 * from the window's edges, and never leaves its containing block's content box (`limits`), its
 * margins included, as `position: sticky` would. `null` where it has no room to move.
 */
export function stickyPath(
  box: Span & { marginTop: number; marginBottom: number },
  limits: Span,
  insets: { top: number | null; bottom: number | null },
  windowHeight: number,
): StickyPath | null {
  if (insets.top !== null) {
    const room = limits.bottom - box.marginBottom - box.bottom

    return room > 0 ? { anchor: box.top - insets.top, lo: 0, hi: room } : null
  }
  if (insets.bottom !== null) {
    const room = box.top - box.marginTop - limits.top

    return room > 0 ? { anchor: box.bottom - windowHeight + insets.bottom, lo: -room, hi: 0 } : null
  }

  return null
}

/** The shift a path gives at the window's scroll offset `y`. */
export const shiftAt = ({ anchor, lo, hi }: StickyPath, y: number) =>
  Math.min(hi, Math.max(lo, y - anchor))

/**
 * A path as keyframes ranged in pixels of scroll. Spread over the timeline's whole range instead,
 * they would slip whenever the page grew, as it does when "Show map" arrives.
 */
export function stickyAnimation({ anchor, lo, hi }: StickyPath) {
  return {
    keyframes: [{ translate: `0 ${lo}px` }, { translate: `0 ${hi}px` }],
    rangeStart: `${anchor + lo}px`,
    rangeEnd: `${anchor + hi}px`,
  }
}

// Within half a pixel: a path measured off a moved box comes back a hair off, and rebuilding its
// animation for that costs style work on every lay.
const samePath = (a: StickyPath, b: StickyPath) =>
  (['anchor', 'lo', 'hi'] as const).every((key) => Math.abs(a[key] - b[key]) < 0.5)

const clips = (style: CSSStyleDeclaration) =>
  [style.overflowX, style.overflowY].some((value) => /^(hidden|auto|scroll)$/.test(value))

/**
 * Whether the scroll container nearest `from` is one that cannot scroll, so a sticky element in it
 * never moves however the page does. `<body>` is no container while `<html>` leaves its overflow
 * visible: the window takes it over. ⚠ Guarded: the host's page owns these boxes.
 */
export function stickyTrapped(from: Element): boolean {
  try {
    const doc = from.ownerDocument
    const win = doc.defaultView

    if (!win) return false
    for (const node of ancestors(from)) {
      if (node === doc.documentElement) break
      if (
        clips(win.getComputedStyle(node)) &&
        (node !== doc.body || clips(win.getComputedStyle(doc.documentElement)))
      ) {
        return node.scrollHeight <= node.clientHeight + 1
      }
    }
  } catch {
    // A host that broke a read leaves native sticky to it.
  }

  return false
}

const num = (value: string) => parseFloat(value) || 0
const inset = (value: string) => (value === 'auto' ? null : num(value))

/**
 * `element`'s path, from where it lies in flow: its rect carries the `shift` it has now, its
 * block's does not. `null` unless it is sticky and trapped itself, so a part in a box of our own
 * that scrolls is left to stick there.
 */
function pathFor(element: HTMLElement, win: Window, shift: number): StickyPath | null {
  const style = win.getComputedStyle(element)

  if (style.position !== 'sticky' || !stickyTrapped(element)) return null
  // The containing block: the nearest ancestor with a box of its own.
  let block = element.parentElement

  while (block && win.getComputedStyle(block).display === 'contents') block = block.parentElement
  if (!block) return null

  const y = win.scrollY
  const rect = element.getBoundingClientRect()
  const outer = block.getBoundingClientRect()
  const inner = win.getComputedStyle(block)

  return stickyPath(
    {
      top: rect.top + y - shift,
      bottom: rect.bottom + y - shift,
      marginTop: num(style.marginTop),
      marginBottom: num(style.marginBottom),
    },
    {
      top: outer.top + y + num(inner.borderTopWidth) + num(inner.paddingTop),
      bottom: outer.bottom + y - num(inner.borderBottomWidth) - num(inner.paddingBottom),
    },
    { top: inset(style.top), bottom: inset(style.bottom) },
    win.innerHeight,
  )
}

/**
 * Keeps the sticky parts under `root` stuck where the host's page traps sticky (`stickyTrapped`),
 * and does nothing anywhere else. ⚠ Each path runs on the window's scroll timeline, which moves it
 * in the same frame as the scroll: set from a scroll listener the parts land a frame late and
 * stutter, so only a browser that cannot range a scroll animation gets one. `translate`, so no
 * class's `transform` is lost.
 * shortcut: the window is taken as the scroller; read the scroller's own box if a host whose
 * scrolling box is not the window ever traps sticky.
 */
export function useStickyFallback(root: HTMLElement | null) {
  useEffect(() => {
    const doc = root?.ownerDocument
    const win = doc?.defaultView
    const scroller = doc?.scrollingElement

    if (!root || !doc || !win || !scroller || typeof ResizeObserver === 'undefined') return

    const timeline =
      'ScrollTimeline' in win && 'rangeStart' in win.Animation.prototype
        ? new win.ScrollTimeline({ source: scroller, axis: 'block' })
        : null
    const parts = new Map<HTMLElement, { path: StickyPath; animation: Animation | null }>()
    let frame = 0

    const release = (element: HTMLElement) => {
      parts.get(element)?.animation?.cancel()
      element.style.translate = ''
      parts.delete(element)
    }
    const follow = () => {
      const y = win.scrollY

      for (const [element, { path }] of parts) element.style.translate = `0 ${shiftAt(path, y)}px`
    }
    // Every path is measured before any is set. A new animation starts before the old one is
    // cancelled, so no frame goes without a shift, which would show as a jump.
    const lay = () => {
      frame = 0

      const next = new Map<HTMLElement, StickyPath>()

      try {
        if (scroller.scrollHeight > scroller.clientHeight && stickyTrapped(root)) {
          const y = win.scrollY

          for (const element of root.querySelectorAll<HTMLElement>(STICKY)) {
            const part = parts.get(element)
            const path = pathFor(element, win, part ? shiftAt(part.path, y) : 0)

            if (path) next.set(element, path)
          }
        }
      } catch {
        // A host that broke a read leaves native sticky to it.
        next.clear()
      }
      for (const element of parts.keys()) if (!next.has(element)) release(element)
      for (const [element, path] of next) {
        const before = parts.get(element)

        if (before && samePath(before.path, path)) continue
        const { keyframes, ...range } = stickyAnimation(path)

        parts.set(element, {
          path,
          animation: timeline && element.animate(keyframes, { timeline, fill: 'both', ...range }),
        })
        before?.animation?.cancel()
      }
      if (!timeline) follow()
    }
    const relay = () => {
      if (!frame) frame = win.requestAnimationFrame(lay)
    }
    // The host's page above the widget moves it too, and a class or a scroll lock on `<html>` or
    // `<body>` can trap sticky, or free it, without resizing anything.
    const resized = new ResizeObserver(relay)
    const restyled = new MutationObserver(relay)

    resized.observe(root)
    resized.observe(doc.documentElement)
    for (const node of [doc.documentElement, doc.body]) {
      restyled.observe(node, { attributeFilter: ['class', 'style', 'data-scroll-locked'] })
    }
    win.addEventListener('resize', relay)
    if (!timeline) win.addEventListener('scroll', follow, { passive: true })

    return () => {
      win.cancelAnimationFrame(frame)
      resized.disconnect()
      restyled.disconnect()
      win.removeEventListener('resize', relay)
      win.removeEventListener('scroll', follow)
      for (const element of parts.keys()) release(element)
    }
  }, [root])
}
