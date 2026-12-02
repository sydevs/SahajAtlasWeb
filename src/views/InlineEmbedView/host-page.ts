import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { getThemeRoot } from '@/hooks/use-theme'
import { type Box, tooSmall } from '@/views/InlineEmbedView/fit'

/**
 * What the inline embed reads off, and writes onto, the HOST's page: its own element, the
 * host's header, the host's main heading, and the host's height rule. Kept apart from the view
 * so a spec can drive it in jsdom without the map.
 *
 * ⚠ Every read is guarded, like every host-DOM read in this app: hosts patch
 * `getBoundingClientRect` and friends, and a throw here would take the inline embed down with it.
 */

/**
 * The document and window the widget renders in: `at`'s own, else the theme root's, rather than
 * this script's globals. They are one and the same on a host's page; a component library that
 * renders a story into a frame from its own window (Ladle's widths) is where they part, and the
 * page to read is the frame's.
 */
function widgetPage(at?: Element | null): { doc: Document; win: Window } {
  const doc = (at ?? getThemeRoot()).ownerDocument

  return { doc, win: doc.defaultView ?? window }
}

/** The `<sahaj-atlas>` element this widget renders in, or `null` standalone. */
export function hostElement(): HTMLElement | null {
  const root = getThemeRoot().getRootNode()

  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null
}

/**
 * How far down the host's own header reaches, in px. Two questions, because a header can be in
 * view now and scroll away, or be further down now and pin itself to the top later:
 *
 * - `now` — what covers the top of the window at this moment: where the expanded map starts.
 * - `stuck` — what pins itself to the top once the page scrolls: where the inline map sticks.
 *
 * The host states it with `--sahaj-atlas-header` on the element or any ancestor, which answers
 * both. Failing that, the widget looks for the header itself: a fixed or sticky bar, a `<header>`
 * or a `role="banner"`. Failing both, zero — the expanded map covers the whole screen.
 *
 * ⚠ Not the WordPress plugin's `--sahaj-atlas-top`, which is where the atlas element starts in
 * the document — the header's bottom only while nothing else sits between them.
 *
 * `host` is the `<sahaj-atlas>` element, or, where the widget renders without one, its own
 * outermost box: the header is looked for outside it, in its own document.
 */
export function headerOffset(host: HTMLElement | null, when: 'now' | 'stuck'): number {
  try {
    // Pixels only. A `4rem` read as 4 would put the expanded map over the header it names, so
    // anything else falls through to looking for the header.
    const stated = /^(\d*\.?\d+)(px)?$/.exec(
      getComputedStyle(host ?? widgetPage().doc.documentElement)
        .getPropertyValue('--sahaj-atlas-header')
        .trim(),
    )

    if (stated) return Number(stated[1])

    const covers = when === 'now' ? coversNow : coversStuck

    return Math.round(Math.max(0, ...headerCandidates(host).map(covers)))
  } catch {
    return 0
  }
}

/**
 * `headerOffset`, while `active`, measured again — once a frame at most — whenever the window
 * resizes, re-rendering only when the answer moves: a header's height moves at the host's own
 * breakpoints, and a window can start out degenerate, as a frame does before its page sizes it
 * (a header taller than 40% of a window of no height is no bar), while a phone's collapsing
 * address bar changes nothing it reads.
 *
 * Measured in render, so the expanded map's first frame already starts below the header, rather
 * than covering the point the search reads.
 *
 * shortcut: a header that changes height without a resize (hiding on scroll, a dismissed promo
 * bar) keeps its old offset; a host with one states `--sahaj-atlas-header`. Observe the header
 * found, if a host ever needs more.
 */
export function useHeaderOffset(
  host: HTMLElement | null,
  when: 'now' | 'stuck',
  active = true,
): number {
  const [moved, setMoved] = useState(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `moved` re-runs the read once the answer has changed
  const offset = useMemo(() => (active ? headerOffset(host, when) : 0), [host, when, active, moved])
  const shown = useRef(offset)

  useLayoutEffect(() => {
    shown.current = offset
  }, [offset])

  useEffect(() => {
    if (!active) return

    let frame = 0
    const measure = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (headerOffset(host, when) !== shown.current) setMoved((count) => count + 1)
      })
    }

    // Once after the first paint too: a header the page commits alongside the widget, or lays out
    // after it, is not there yet when the render reads it.
    measure()
    const { win } = widgetPage(host)

    win.addEventListener('resize', measure)

    return () => {
      cancelAnimationFrame(frame)
      win.removeEventListener('resize', measure)
    }
  }, [active, host, when])

  return offset
}

/**
 * Where a header could be: whatever sits across the top edge of the window, the page's own
 * `<header>` and banner landmarks, and their ancestors, since the element that sticks is often a
 * wrapper. Never anything of the widget's own.
 */
function headerCandidates(host: HTMLElement | null): Element[] {
  const { doc, win } = widgetPage(host)
  const found = new Set<Element>()
  const climb = (start: Element | null) => {
    for (let element = start; element && element !== doc.body; element = element.parentElement)
      found.add(element)
  }

  for (const fraction of [0.25, 0.5, 0.75])
    climb(doc.elementFromPoint(win.innerWidth * fraction, 1))
  for (const landmark of doc.querySelectorAll('header, [role="banner"]')) climb(landmark)

  return [...found].filter(
    (element) => !host || (!host.contains(element) && !element.contains(host)),
  )
}

// A bar, not a takeover or a sidebar: most of the window's width, little of its height.
const isBar = (rect: DOMRect, element: Element) => {
  const { win } = widgetPage(element)

  return rect.width >= win.innerWidth / 2 && rect.height < win.innerHeight * 0.4
}

function coversNow(element: Element): number {
  const rect = element.getBoundingClientRect()
  const { position } = getComputedStyle(element)
  const header =
    position === 'fixed' ||
    position === 'sticky' ||
    // A `<header>` inside sectioning content heads that section, not the page (HTML-AAM).
    (element.localName === 'header' && !element.closest('article, aside, main, nav, section')) ||
    element.getAttribute('role') === 'banner'

  return header && isBar(rect, element) && rect.top <= 1 && rect.bottom > 0 ? rect.bottom : 0
}

function coversStuck(element: Element): number {
  const { position, top } = getComputedStyle(element)
  const rect = element.getBoundingClientRect()

  if (position !== 'fixed' && position !== 'sticky') return 0

  // `top: auto` pins nothing for a sticky element, and leaves a fixed one where it sits.
  const pinnedAt = top === 'auto' ? (position === 'fixed' ? rect.top : NaN) : parseFloat(top)

  // A header pinned partly above the window (one that retracts) covers only what shows of it.
  return pinnedAt <= 1 && isBar(rect, element) ? Math.max(0, pinnedAt + rect.height) : 0
}

/**
 * Whether the host's page already has a main heading of its own, outside this element. A
 * server-rendered fallback inside `<sahaj-atlas>` is replaced by the widget, so it does not count.
 */
export function pageHasHeading(host: HTMLElement | null): boolean {
  try {
    return [...widgetPage().doc.querySelectorAll('h1')].some((heading) => !host?.contains(heading))
  } catch {
    return false
  }
}

/**
 * Whether the content cannot reach the page: the host's box holds it in, or an ancestor clips
 * what grows past it — a site builder's frame, an app shell that never scrolls. An ancestor that
 * scrolls reaches it, so the search stops there.
 */
function cannotGrow(host: HTMLElement, content: HTMLElement): boolean {
  try {
    if (content.offsetHeight > host.clientHeight + 1) return true

    const bottom = host.getBoundingClientRect().bottom

    for (let ancestor = host.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const { overflowY } = getComputedStyle(ancestor)

      if (overflowY === 'auto' || overflowY === 'scroll') return false
      if (
        (overflowY === 'hidden' || overflowY === 'clip') &&
        ancestor.getBoundingClientRect().bottom < bottom - 1
      )
        return true
    }

    return false
  } catch {
    return false
  }
}

// How long a clip must last before the embed boxes for good: longer than an accordion or tab
// panel takes to open, which clips everything inside it while it animates.
const CLIP_SETTLE_MS = 600

// What the host's own height rule is overridden with, so the inline embed is as tall as its
// content. Inline `!important` outranks any author rule.
const GROW = [
  ['max-height', 'none'],
  // A scroll container would also take the inline map's `sticky` away from the page.
  ['overflow', 'visible'],
] as const

/**
 * Lets the host element grow to fit, and says whether it could not (`boxed`).
 *
 * Where the content cannot reach the page, the element takes its box's full height instead, and
 * the content scrolls within it, so nothing is cut off and nothing spills over the page below.
 * Once boxed, it stays boxed: growing again would only clip again. So only a clip still there once
 * the page has settled boxes it. The previous inline values come back on unmount.
 */
export function useGrowHost(host: HTMLElement | null, content: HTMLElement | null): boolean {
  const [boxed, setBoxed] = useState(false)

  useLayoutEffect(() => {
    if (!host) return

    const style = host.style
    const grow: (readonly [string, string])[] = [...GROW, ['height', boxed ? '100%' : 'auto']]

    if (getComputedStyle(host).display === 'inline') grow.push(['display', 'block'])

    const before = grow.map(
      ([property]) =>
        [property, style.getPropertyValue(property), style.getPropertyPriority(property)] as const,
    )

    for (const [property, value] of grow) style.setProperty(property, value, 'important')

    return () => {
      for (const [property, value, priority] of before) {
        if (value) style.setProperty(property, value, priority)
        else style.removeProperty(property)
      }
    }
  }, [host, boxed])

  useLayoutEffect(() => {
    if (!host || !content || boxed || typeof ResizeObserver === 'undefined') return

    let settling: ReturnType<typeof setTimeout> | undefined
    const check = () => {
      clearTimeout(settling)
      if (!cannotGrow(host, content)) return
      settling = setTimeout(() => {
        if (cannotGrow(host, content)) setBoxed(true)
      }, CLIP_SETTLE_MS)
    }
    const observer = new ResizeObserver(check)

    observer.observe(host)
    observer.observe(content)
    check()

    return () => {
      clearTimeout(settling)
      observer.disconnect()
    }
  }, [host, content, boxed])

  return boxed
}

/** Is this document in a frame? A frame is a box its page cannot grow past. */
function framed(): boolean {
  try {
    return window.self !== window.top
  } catch {
    // A cross-origin parent that refuses the comparison is a frame too.
    return true
  }
}

/**
 * The widget's box while it is too small for the inline atlas (`fit.ts`), else `null`.
 *
 * `box` is the widget's outermost element, which fills the host element when `boxed`. A framed
 * document cannot grow past its frame either, so there the window's height is the box's height.
 * The box is the one measured as it crossed the floor: a resize either side of it re-renders
 * nothing.
 */
export function useTooSmall(box: HTMLElement | null, boxed: boolean): Box | null {
  const [small, setSmall] = useState<Box | null>(null)

  useLayoutEffect(() => {
    if (!box || typeof ResizeObserver === 'undefined') return

    const inFrame = framed()
    const measure = () => {
      try {
        const { width, height } = box.getBoundingClientRect()
        const next = tooSmall(
          { width, height: inFrame && !boxed ? window.innerHeight : height },
          !boxed && !inFrame,
        )

        setSmall((previous) => ((previous === null) === (next === null) ? previous : next))
      } catch {
        // A host that broke the measurement keeps the atlas it had.
      }
    }
    const observer = new ResizeObserver(measure)

    observer.observe(box)
    window.addEventListener('resize', measure)
    measure()

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [box, boxed])

  return small
}

/** WCAG's floor for body text, which the widget's own text must clear on the host's background. */
export const SURFACE_CONTRAST = 4.5

type Rgba = [number, number, number, number]

/** Any CSS color the browser resolves, as sRGB channels (0–255) and an alpha (0–1). */
function toRgba(color: string, paint: CanvasRenderingContext2D): Rgba | null {
  paint.clearRect(0, 0, 1, 1)
  paint.fillStyle = '#000'
  paint.fillStyle = color
  paint.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data

  return [r, g, b, a / 255]
}

const luminance = ([r, g, b]: Rgba) => {
  const linear = (channel: number) => {
    const c = channel / 255

    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }

  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/** The WCAG contrast ratio of two opaque colors. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (light + 0.05) / (dark + 0.05)
}

/** `top` laid over `bottom`, as the page paints a translucent background over what is behind it. */
const over = (top: Rgba, bottom: Rgba): Rgba => {
  const mix = (i: number) => Math.round(top[i] * top[3] + bottom[i] * (1 - top[3]))

  return [mix(0), mix(1), mix(2), 1]
}

/** The element's parent, stepping out of a shadow root to its host. */
const parentAcross = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement
  const root = element.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

/**
 * The color the page shows behind `element`: every ancestor's background, out through the shadow
 * root to the host's page, laid over the next, down to the first opaque one, or over white, a
 * canvas's default. `null` where it cannot be read, and the caller keeps a surface of its own.
 */
export function backgroundBehind(element: Element, paint: CanvasRenderingContext2D): Rgba | null {
  try {
    const layers: Rgba[] = []

    for (let at = parentAcross(element); at; at = parentAcross(at)) {
      const layer = toRgba(getComputedStyle(at).backgroundColor, paint)

      if (!layer) return null
      if (layer[3] === 0) continue
      layers.push(layer)
      if (layer[3] === 1) break
    }

    return layers.reduceRight<Rgba>((under, layer) => over(layer, under), [255, 255, 255, 1])
  } catch {
    return null
  }
}

/**
 * Whether the widget can show through to the host's page: its own text clears
 * `SURFACE_CONTRAST` on the background behind it. If so, `surface` is that background, for what
 * has to cover the rows scrolling under it (a sticky band) to paint in. If not, or where the host
 * cannot be read, the widget takes its own background (`surface` undefined).
 *
 * Read again when the theme changes, since that changes the widget's text color.
 */
export function useHostSurface(
  box: HTMLElement | null,
  theme: string,
): { shows: boolean; surface?: string } {
  const [answer, setAnswer] = useState<{ shows: boolean; surface?: string }>({ shows: false })

  useLayoutEffect(() => {
    if (!box) return setAnswer({ shows: false })

    try {
      const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const behind = paint && backgroundBehind(box, paint)
      const text = paint && toRgba(getComputedStyle(box).color, paint)

      if (!behind || !text) return setAnswer({ shows: false })

      const shows = contrastRatio(over(text, behind), behind) >= SURFACE_CONTRAST

      setAnswer(shows ? { shows, surface: `rgb(${behind.slice(0, 3).join(' ')})` } : { shows })
    } catch {
      setAnswer({ shows: false })
    }
  }, [box, theme])

  return answer
}
