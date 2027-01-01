import type { Fit } from '@/types/readiness'

import { useLayoutEffect, useState } from 'react'

import { ancestors } from '@/config/theme/host-background'
import { useMeasured } from '@/hooks/use-measured'
import { getThemeRoot } from '@/hooks/use-theme'
import { framed } from '@/lib/overlay'
import { tooSmall } from '@/views/InlineEmbedView/fit'

/**
 * What the inline embed reads off, and writes onto, the HOST's page: its own element, the host's
 * header, its main heading and its height rule. Kept apart from the view so a spec can drive it in
 * jsdom without the map. ⚠ Every read is guarded: hosts patch `getBoundingClientRect` and friends,
 * and a throw here would take the inline embed down with it.
 */

/**
 * The document and window the widget renders in: `at`'s own, else the theme root's, rather than
 * this script's globals. They are one and the same on a host's page; a component library that
 * renders a story into a frame from its own window (Storybook's widths) is where they part, and the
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
 * How far down the host's own header reaches, in px: stated by the host with `--sahaj-atlas-header`
 * on the element or any ancestor, else looked for (`headerCandidates`), else zero. Three answers,
 * because a header can be in view now and scroll away, or sit further down and pin itself later:
 *
 * - `now` — what covers the top of the window at this moment: where the expanded map starts.
 * - `stuck` — what pins itself to the top once the page scrolls: where the inline map sticks.
 * - `pinned` — `stuck` counting fixed bars only: what a theme pins from script turns fixed, while a
 *   sticky bar met further down sticks only within its own section.
 *
 * ⚠ Not the WordPress plugin's `--sahaj-atlas-top`, which is where the atlas ELEMENT starts.
 */
export function headerOffset(host: HTMLElement | null, when: 'now' | 'stuck' | 'pinned'): number {
  try {
    // Pixels only. A `4rem` read as 4 would put the expanded map over the header it names, so
    // anything else falls through to looking for the header.
    const stated = /^(\d*\.?\d+)(px)?$/.exec(
      getComputedStyle(host ?? widgetPage().doc.documentElement)
        .getPropertyValue('--sahaj-atlas-header')
        .trim(),
    )

    if (stated) return Number(stated[1])

    return Math.round(Math.max(0, ...headerCandidates(host).map(COVERS[when])))
  } catch {
    return 0
  }
}

/**
 * `headerOffset`, while `active`, read before the first paint — so the expanded map's first frame
 * already starts below the header — then again once a frame at most after that paint (a header laid
 * out after the widget is not there yet at mount) and on every resize, at the host's breakpoints.
 *
 * While `stuck` has found no header it looks again on scroll, for one a theme pins from script only
 * once the page scrolls (fixto, on shrimataji.org). It stops once it has one, so the inline map's
 * bands never follow a header that hides: following one live made them jump.
 *
 * shortcut: a header that changes height without a resize (a dismissed promo bar) keeps its old
 * offset; such a host states `--sahaj-atlas-header`. Observe the header found if one needs more.
 */
export function useHeaderOffset(
  host: HTMLElement | null,
  when: 'now' | 'stuck',
  active = true,
): number {
  const [offset, setOffset] = useState(0)

  useLayoutEffect(() => {
    if (!active) {
      setOffset(0)

      return
    }

    const { win } = widgetPage(host)
    let frame = 0
    let found = 0
    // A resize asks the whole question again; a scroll only for a header pinned since.
    let afresh = true
    const read = () => {
      found = headerOffset(host, afresh ? when : 'pinned')
      afresh = false
      setOffset(found)
    }
    const schedule = () => {
      frame ||= win.requestAnimationFrame(() => {
        frame = 0
        read()
      })
    }
    const measure = () => {
      afresh = true
      schedule()
    }
    const scrolled = () => {
      if (!found) schedule()
    }

    read()
    measure()
    win.addEventListener('resize', measure)
    if (when === 'stuck') win.addEventListener('scroll', scrolled, { passive: true })

    return () => {
      win.cancelAnimationFrame(frame)
      win.removeEventListener('resize', measure)
      win.removeEventListener('scroll', scrolled)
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

  // ⚠ While the map is open, its modal layer writes `pointer-events: none` on the host's body, and
  // a hit test skips what takes no pointer: the read after the map opens would find no header and
  // move the map back under it. Lifted for the synchronous hit test only, and only then, since
  // the widget's own host-background watch observes that attribute.
  const blocked = doc.body.style.pointerEvents === 'none'

  // `!important` beats an author rule forcing `none`; the restore drops it, as Radix left it.
  if (blocked) doc.body.style.setProperty('pointer-events', 'auto', 'important')

  try {
    for (const fraction of [0.25, 0.5, 0.75])
      climb(doc.elementFromPoint(win.innerWidth * fraction, 1))
  } finally {
    if (blocked) doc.body.style.pointerEvents = 'none'
  }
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
  const { position, zIndex } = getComputedStyle(element)
  const header =
    position === 'fixed' ||
    position === 'sticky' ||
    // Layered over the top of the PAGE, as a theme lays out a header it pins only once the page
    // scrolls. Not a layered band further down that happens to cross the window's top.
    (position === 'absolute' &&
      Number(zIndex) > 0 &&
      rect.top + widgetPage(element).win.scrollY <= 1) ||
    // A `<header>` inside sectioning content heads that section, not the page (HTML-AAM).
    (element.localName === 'header' && !element.closest('article, aside, main, nav, section')) ||
    element.getAttribute('role') === 'banner'

  return header && isBar(rect, element) && rect.top <= 1 && rect.bottom > 0 ? rect.bottom : 0
}

function coversStuck(element: Element): number {
  const { position, top } = getComputedStyle(element)

  if (position !== 'fixed' && position !== 'sticky') return 0

  const rect = element.getBoundingClientRect()

  // `top: auto` pins nothing for a sticky element, and leaves a fixed one where it sits.
  const pinnedAt = top === 'auto' ? (position === 'fixed' ? rect.top : NaN) : parseFloat(top)

  // A header pinned partly above the window (one that retracts) covers only what shows of it.
  return pinnedAt <= 1 && isBar(rect, element) ? Math.max(0, pinnedAt + rect.height) : 0
}

const COVERS = {
  now: coversNow,
  stuck: coversStuck,
  pinned: (element: Element) =>
    getComputedStyle(element).position === 'fixed' ? coversStuck(element) : 0,
}

/**
 * The host page's own main heading, outside this element: `seen` on screen, `unseen` where it is
 * only visually hidden (an `sr-only` title still names the page to a screen reader), or `null`.
 * A server-rendered fallback inside `<sahaj-atlas>` is replaced by the widget, and an `h1` hidden
 * from everyone (`display: none`, `visibility: hidden` — Wix hides an element that way) titles
 * nothing, so neither counts.
 */
export function hostHeading(host: HTMLElement | null): 'seen' | 'unseen' | null {
  try {
    let found: 'seen' | 'unseen' | null = null

    for (const heading of widgetPage().doc.querySelectorAll('h1')) {
      if (host?.contains(heading) || getComputedStyle(heading).visibility !== 'visible') continue
      const { width, height } = heading.getBoundingClientRect()

      // No box at all: `display: none`, on it or an ancestor.
      if (!width && !height) continue
      if (width > 1 && height > 1) return 'seen'
      found = 'unseen'
    }

    return found
  } catch {
    return null
  }
}

/**
 * The space the inline box keeps from the window's sides where the host gives it none: its
 * element's content runs to the window's left or right edge.
 */
export function useHostGutter(host: HTMLElement | null): number {
  return useMeasured(host, gutterFor, 0)
}

function gutterFor(host: HTMLElement): number {
  try {
    const { left, right, width } = host.getBoundingClientRect()
    const style = getComputedStyle(host)
    const px = (value: string) => parseFloat(value) || 0
    const start = left + px(style.borderLeftWidth) + px(style.paddingLeft)
    const end = right - px(style.borderRightWidth) - px(style.paddingRight)
    const windowWidth = host.ownerDocument.documentElement.clientWidth

    if (!width || (start > 1 && end < windowWidth - 1)) return 0

    // The crossing and the wide page's gutter are the theme root's own tokens, read rather than
    // copied: this gutter is a style on the element AROUND the box, outside the box's container
    // queries, so nothing else would hold the two in step. A phone's 16px answers to no token.
    const theme = getComputedStyle(getThemeRoot())
    const token = (name: string) => px(theme.getPropertyValue(name))

    return width >= token('--container-sy-cols') ? token('--spacing-gutter') : 16
  } catch {
    return 0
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

    const grow: (readonly [string, string])[] = [...GROW, ['height', boxed ? '100%' : 'auto']]

    if (getComputedStyle(host).display === 'inline') grow.push(['display', 'block'])

    // A property the host had no inline value of returns removed, not emptied.
    const before = grow.map(
      ([property]) =>
        [
          property,
          host.style.getPropertyValue(property),
          host.style.getPropertyPriority(property),
        ] as const,
    )

    for (const [property, value] of grow) host.style.setProperty(property, value, 'important')

    return () => {
      for (const [property, value, priority] of before) {
        if (value) host.style.setProperty(property, value, priority)
        else host.style.removeProperty(property)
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

/**
 * The widget's box while it is too small for the inline atlas (`fit.ts`), `null` while it fits,
 * and `undefined` until a box with layout has been measured — before the ref attaches, and for as
 * long as `fit.ts` answers that a zero-sided box is no measurement.
 *
 * ⚠ **`null` is an answer, not a default.** It reaches the readiness marker, where SahajCloud's
 * verifier reads it as "has room" (`lib/embed-report/marker.ts`).
 *
 * `box` is the widget's outermost element, which fills the host element when `boxed`. A framed
 * document cannot grow past its frame either, so there the window's height is the box's height. The
 * box measured is the one that crossed the floor: a resize either side re-renders nothing.
 */
export function useTooSmall(box: HTMLElement | null, boxed: boolean): Fit | undefined {
  const [small, setSmall] = useState<Fit | undefined>(undefined)

  useLayoutEffect(() => {
    if (!box || typeof ResizeObserver === 'undefined') return

    const inFrame = framed()
    const { win } = widgetPage(box)
    const measure = () => {
      try {
        const { width, height } = box.getBoundingClientRect()
        const next = tooSmall(
          { width, height: inFrame && !boxed ? win.innerHeight : height },
          !boxed && !inFrame,
        )

        setSmall((previous) => (previous != null && next != null ? previous : next))
      } catch {
        // A host that broke the measurement keeps the atlas it had.
      }
    }
    const observer = new ResizeObserver(measure)

    observer.observe(box)
    win.addEventListener('resize', measure)
    measure()

    return () => {
      observer.disconnect()
      win.removeEventListener('resize', measure)
    }
  }, [box, boxed])

  return small
}
