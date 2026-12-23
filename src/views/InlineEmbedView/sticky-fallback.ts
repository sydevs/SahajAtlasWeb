import { useEffect } from 'react'

/**
 * Sticky parts of the inline column that still stick on a host page that traps `position: sticky`.
 *
 * A host that sets `overflow` on both `<html>` and `<body>` (wemeditate.com's `overflow-x: hidden`)
 * makes `<body>` a scroll container that never scrolls while the window does. Every sticky element
 * inside it sticks to that box, so none moves: "Show map" sat below the list, off the screen.
 * Where that is so, each part is moved with `translate` along the path sticking would take it.
 */

// Every inline part that sticks: a `sticky` utility in its classes, or the results band, which
// `sticky-search` (`globals.css`) makes sticky. Only those whose computed position is sticky move.
const STICKY = "[class*='sticky'], .sy-results-band"

type Span = { top: number; bottom: number }

/** A point on a part's path: at the window's scroll offset `scroll`, it is moved by `shift`. */
type Stop = { scroll: number; shift: number }

/**
 * Where a sticky box is moved as the window scrolls, all in page coordinates: two stops, held flat
 * before the first and after the last. It keeps `insets` from the window's edges, and never leaves
 * its containing block's content box (`limits`), margins included, as `position: sticky` would.
 * `null` where it has no room to move.
 */
export function stickyPath(
  box: Span & { marginTop: number; marginBottom: number },
  limits: Span,
  insets: { top: number | null; bottom: number | null },
  windowHeight: number,
): [Stop, Stop] | null {
  if (insets.top !== null) {
    const start = box.top - insets.top
    const room = limits.bottom - box.marginBottom - box.bottom

    return room > 0
      ? [
          { scroll: start, shift: 0 },
          { scroll: start + room, shift: room },
        ]
      : null
  }
  if (insets.bottom !== null) {
    const end = box.bottom - windowHeight + insets.bottom
    const room = box.top - box.marginTop - limits.top

    return room > 0
      ? [
          { scroll: end - room, shift: -room },
          { scroll: end, shift: 0 },
        ]
      : null
  }

  return null
}

const samePath = (a: [Stop, Stop], b: [Stop, Stop]) =>
  a.every((stop, i) => stop.scroll === b[i].scroll && stop.shift === b[i].shift)

/** The shift a path gives at the window's scroll offset `scroll`. */
export function shiftAt([from, to]: [Stop, Stop], scroll: number): number {
  if (scroll <= from.scroll) return from.shift
  if (scroll >= to.scroll) return to.shift

  return from.shift + ((scroll - from.scroll) / (to.scroll - from.scroll)) * (to.shift - from.shift)
}

/**
 * A path as an animation on the window's scroll timeline. Its range is in pixels of scroll, so the
 * page growing under it, as it does when "Show map" arrives, moves nothing: keyframes spread over
 * the timeline's whole range would slip by the growth until they were laid again.
 */
export function stickyAnimation([from, to]: [Stop, Stop]) {
  return {
    keyframes: [{ translate: `0 ${from.shift}px` }, { translate: `0 ${to.shift}px` }],
    rangeStart: `${from.scroll}px`,
    rangeEnd: `${to.scroll}px`,
  }
}

const clips = (style: CSSStyleDeclaration) =>
  [style.overflowX, style.overflowY].some((value) => /^(hidden|auto|scroll)$/.test(value))

const parentAcross = (node: Element): Element | null => {
  const parent = node.parentNode

  return parent instanceof ShadowRoot ? parent.host : parent instanceof Element ? parent : null
}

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
    for (let node = parentAcross(from); node && node !== doc.documentElement;) {
      if (
        clips(win.getComputedStyle(node)) &&
        (node !== doc.body || clips(win.getComputedStyle(doc.documentElement)))
      ) {
        return node.scrollHeight <= node.clientHeight + 1
      }
      node = parentAcross(node)
    }
  } catch {
    // A host that broke a read leaves native sticky to it.
  }

  return false
}

const px = (value: string) => (value === 'auto' ? null : parseFloat(value) || 0)

/** The shift `translate` gives an element now, ours or an animation's. */
const shiftNow = (style: CSSStyleDeclaration) =>
  parseFloat(style.translate.split(' ')[1] ?? '') || 0

/** `element`'s path in page coordinates, from where it lies in flow. */
function pathFor(element: HTMLElement, win: Window): [Stop, Stop] | null {
  const style = win.getComputedStyle(element)

  if (style.position !== 'sticky') return null
  // The containing block: the nearest ancestor with a box of its own.
  let block = element.parentElement

  while (block && win.getComputedStyle(block).display === 'contents') block = block.parentElement
  if (!block) return null

  const y = win.scrollY
  // Where it lies in flow: its own rect carries the shift it has now, its block's does not.
  const flow = y - shiftNow(style)
  const rect = element.getBoundingClientRect()
  const outer = block.getBoundingClientRect()
  const inner = win.getComputedStyle(block)

  return stickyPath(
    {
      top: rect.top + flow,
      bottom: rect.bottom + flow,
      marginTop: parseFloat(style.marginTop) || 0,
      marginBottom: parseFloat(style.marginBottom) || 0,
    },
    {
      top:
        outer.top +
        y +
        (parseFloat(inner.borderTopWidth) || 0) +
        (parseFloat(inner.paddingTop) || 0),
      bottom:
        outer.bottom +
        y -
        (parseFloat(inner.borderBottomWidth) || 0) -
        (parseFloat(inner.paddingBottom) || 0),
    },
    { top: px(style.top), bottom: px(style.bottom) },
    win.innerHeight,
  )
}

type ScrollTimelineConstructor = new (options: {
  source: Element | null
  axis: 'block'
}) => AnimationTimeline

/**
 * Keeps the sticky parts under `root` stuck where the host's page traps sticky (`stickyTrapped`),
 * and does nothing anywhere else. Each path runs on a scroll timeline, which the browser moves in
 * the same frame as the scroll; a scroll listener moves them a frame late, and they stutter, so
 * only a browser with no `ScrollTimeline` gets one. `translate`, so no class's `transform` is lost.
 * shortcut: the window is taken as the scroller; read the scroller's own box if a host whose
 * scrolling box is not the window ever traps sticky.
 */
export function useStickyFallback(root: HTMLElement | null) {
  useEffect(() => {
    const doc = root?.ownerDocument
    const win = doc?.defaultView

    if (!root || !doc || !win || typeof ResizeObserver === 'undefined') return

    const Timeline = (win as Window & { ScrollTimeline?: ScrollTimelineConstructor }).ScrollTimeline
    const parts = new Map<HTMLElement, { path: [Stop, Stop]; animation?: Animation }>()
    let frame = 0

    const clear = () => {
      for (const [element, { animation }] of parts) {
        animation?.cancel()
        element.style.translate = ''
      }
      parts.clear()
    }
    const follow = () => {
      for (const [element, { path, animation }] of parts) {
        if (!animation) element.style.translate = `0 ${shiftAt(path, win.scrollY)}px`
      }
    }
    // Every path is measured first, then set. A new animation starts before the old one is
    // cancelled, so no frame goes without a shift, which would show as a jump.
    const lay = () => {
      frame = 0

      const scroller = doc.scrollingElement

      if (!scroller || scroller.scrollHeight <= scroller.clientHeight || !stickyTrapped(root)) {
        return clear()
      }
      const paths = [...root.querySelectorAll<HTMLElement>(STICKY)].map(
        (element) => [element, pathFor(element, win)] as const,
      )

      for (const [element, part] of parts) {
        if (paths.some(([kept, path]) => kept === element && path)) continue
        part.animation?.cancel()
        element.style.translate = ''
        parts.delete(element)
      }
      for (const [element, path] of paths) {
        if (!path) continue
        const before = parts.get(element)

        if (before && samePath(before.path, path)) continue
        const { keyframes, ...range } = stickyAnimation(path)

        parts.set(element, {
          path,
          animation: Timeline
            ? element.animate(keyframes, {
                timeline: new Timeline({ source: scroller, axis: 'block' }),
                fill: 'both',
                ...range,
              } as KeyframeAnimationOptions)
            : undefined,
        })
        before?.animation?.cancel()
      }
      follow()
    }
    const relay = () => {
      if (!frame) frame = win.requestAnimationFrame(lay)
    }
    // The host's page above the widget can move it too, so the page's own box is watched as well.
    const observer = new ResizeObserver(relay)

    observer.observe(root)
    observer.observe(doc.documentElement)
    win.addEventListener('resize', relay)
    if (!Timeline) win.addEventListener('scroll', follow, { passive: true })
    relay()

    return () => {
      win.cancelAnimationFrame(frame)
      observer.disconnect()
      win.removeEventListener('resize', relay)
      win.removeEventListener('scroll', follow)
      clear()
    }
  }, [root])
}
