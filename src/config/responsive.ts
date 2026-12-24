import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { useMediaQuery } from 'react-responsive'

import { useMeasured } from '@/hooks/use-measured'

/**
 * Responsive signals: "how big is the screen" and "how big are WE" are different questions in a
 * layout we do not own, and most of the app wants the second (#107). **container** (`useIsWide`),
 * **viewport** (`useIsWideViewport`) and **input** (`useCoarsePointer`) each answer one, and
 * `src/components/AGENTS.md` holds which behaviour reads which, with the reason for each.
 */

/**
 * The viewport signal has no app call sites left — #169 moved the camera padding to the container
 * one, once a frame and the viewport stopped being the same box — and survives as `useIsWide`'s
 * fallback, right because a widget with nothing to measure spans the viewport. The expanded map's
 * dialog IS a box, taken as the containing block and passed as `frameElement()` (`lib/overlay.ts`).
 */

/**
 * The single width crossing in the app, in px. Below it the drawer is a bottom sheet with a drag
 * handle and a snap ladder; at or above it, an anchored side panel.
 *
 * It stays a number, not a Tailwind screen name: JS reads it and a ResizeObserver measures px, not
 * media queries, so a container query and a media query would otherwise have to be kept in
 * agreement by hand. Tailwind's own `md:` variants still key off the viewport and stay unaffected;
 * the rule file says which of them that is a problem for.
 */
export const WIDE_MIN_PX = 768

/**
 * This is how long a width has to hold before the app acts on it.
 *
 * The drawer direction remounts the drawer wrapper, since vaul's `direction` is not hot-swappable.
 * So a surface resting near the crossing would otherwise thrash-remount, such as a window dragged across 768px, or a host page animating a sidebar open.
 * This damps only CHANGES. The first measurement commits immediately. See `useIsWide`.
 */
const SETTLE_MS = 200

// `useLayoutEffect` warns when React renders on the server.
// The unit lane asserts components through `renderToStaticMarkup`.
// Effects never run there at all, so this distinction only keeps that output warning-free.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** This checks whether the VIEWPORT is wide. Read this only where the screen is genuinely the question. */
export function useIsWideViewport(): boolean {
  return useMediaQuery({ query: `(min-width: ${WIDE_MIN_PX}px)` })
}

/**
 * This checks whether this is a touch device, one that would actually dial a `tel:` link.
 *
 * `(pointer: coarse)` alone is true for a laptop with a touchscreen, which also has a fine pointer and is not a phone.
 * Pairing it with `(hover: none)` is the standard way to ask for a device whose ONLY input is touch.
 * This is deliberately not a width test.
 * A raw `tel:` link is a dead end on a desktop, no matter how narrow the widget's column is.
 * A phone in landscape can also be wider than the crossing.
 */
export function useCoarsePointer(): boolean {
  return useMediaQuery({ query: TOUCH_ONLY_QUERY })
}

/**
 * A device whose only input is touch. `globals.css` restates it in CSS twice: in `touch-target`,
 * and as the `pointer-coarse` variant every drawn touch size uses.
 */
export const TOUCH_ONLY_QUERY = '(hover: none) and (pointer: coarse)'

/** The system colour scheme, read outside React by the theme and by the host-background watch. */
export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)'

// The node lane and a server render reach this through `resolveTheme`, and a host that broke
// `matchMedia` must not take the widget down with it, so an unreadable query is simply absent.
const mediaList = (query: string, win = globalThis.window as Window | undefined) => {
  try {
    return win?.matchMedia?.(query)
  } catch {
    return undefined
  }
}

/**
 * A media query read outside React — in an event handler, or in a module with no component around
 * it. Hooks are the reader everywhere else.
 */
export const mediaMatches = (query: string) => !!mediaList(query)?.matches

/**
 * `mediaMatches`, kept current: calls back on every crossing until the returned function runs.
 *
 * `win` is the window the element belongs to, which inside a frame is not this one. ⚠ The
 * listener calls are optional too: Safari before 14 gives a `MediaQueryList` carrying `addListener`
 * alone, and a host stub may carry neither.
 */
export const watchMedia = (
  query: string,
  onChange: () => void,
  win = globalThis.window as Window | undefined,
) => {
  const media = mediaList(query, win)

  media?.addEventListener?.('change', onChange)

  return () => media?.removeEventListener?.('change', onChange)
}

// The phone sheet's two pixel stops, read by DrawerStack for the sheet and by the camera for the
// map it covers. The peek is the handle's 28px, the 32px Back row, the 8px under it (NavRow's
// `mb-2`), a 26px title line and room to spare: at 88px the title's lower half fell off the
// screen. The open stop shows the Back row, the title, a list row, and a peek of the next.
export const SHEET_PEEK_PX = 104
export const SHEET_OPEN_PX = 356
// The first screen opens taller than the open stop: its title, the search with its location line,
// online classes and the browse heading come before the first country, which must still show.
// Measured at 390×844: the first country row ends 346px into the sheet, so 380px shows it and a
// peek of the next, as the open stop does for other views.
export const SHEET_HOME_PX = 380

// The sheet's third stop, as a share of the box vaul measures against: near full, with the last
// 3% left showing. The boot panel stands at the sheet's stops before vaul exists, and `useFitSnap`
// calls content this tall full, so a copy in any of the three would drift from the sheet itself.
export const WIDE_SNAP = 0.97

// What a phone sheet must still leave of the map above it, for the pin the camera just framed, and
// for the map's control column. It also keeps the camera's padding inside a short contained embed
// (#169), where padding past the canvas makes `fitBounds` refuse the fit outright.
export const MIN_MAP_STRIP_PX = 160

/**
 * Where a box this tall caps the phone sheet's pixel stops: `MIN_MAP_STRIP_PX` of map stays above
 * every stop but near full, so the map's controls show there and "Show map" is left to near full.
 */
export const sheetCap = (boxHeight: number): number =>
  Math.max(SHEET_PEEK_PX, boxHeight - MIN_MAP_STRIP_PX)

/**
 * The height of the box the phone sheet is measured against, as vaul measures it: the frame's own
 * rect, or the window where it has none. Read by the camera too, so its padding and the sheet's
 * stops cannot disagree about the box.
 *
 * ⚠ The rect, not `clientHeight`, which drops the border, rounds, and misses a host
 * `transform: scale()`. FLOORED, so a capped stop always leaves `MIN_MAP_STRIP_PX` above it: half
 * a pixel the other way flips `sheetTall` (`DrawerStack.tsx`) on at the middle stop.
 */
export const sheetBoxHeight = (frame: HTMLElement | null): number =>
  frame ? Math.floor(frame.getBoundingClientRect().height) : (globalThis.window?.innerHeight ?? 0)

const boxHeightOf = (element: HTMLElement) => sheetBoxHeight(element)

/** `sheetBoxHeight`, kept current: `null` until the frame, or the window, is laid out. */
export function useSheetBoxHeight(frame: HTMLElement | null): number | null {
  const framed = useMeasured(frame, boxHeightOf, 0)
  const [windowHeight, setWindowHeight] = useState(() => sheetBoxHeight(null))

  useEffect(() => {
    if (frame) return
    const read = () => setWindowHeight(sheetBoxHeight(null))

    read()
    window.addEventListener('resize', read)

    return () => window.removeEventListener('resize', read)
  }, [frame])

  const height = frame ? framed : windowHeight

  return height > 0 ? height : null
}

/** A pixel stop held down to `cap`. Fractions, and every stop when there is no cap, pass through. */
export const capStop = <T extends number | string | null>(
  point: T,
  cap: number | null,
): T | string =>
  cap !== null && typeof point === 'string' && parseFloat(point) > cap ? `${cap}px` : point

/** The device has a real pointer that can rest on something, so hover can carry content. */
export const REAL_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

/**
 * This checks for a mouse or trackpad, the opposite question to `useCoarsePointer`.
 *
 * Anything revealed on hover needs this gate. iOS sends a fake mouse move before a tap, and when
 * that reveals content Safari treats the tap as a hover and doesn't click.
 */
export function useHasRealPointer(): boolean {
  return useMediaQuery({ query: REAL_POINTER_QUERY })
}

/**
 * Whether the widget itself is wide, measured, not inferred. Pass the widget's own layout root —
 * the inline column, or map mode's frame — or `null` where there is none, such as an unboxed map
 * embed, which spans the viewport and so gets the same answer from it.
 *
 * **Measuring a new element is not damped. A change of width is.** The seed runs in a layout
 * effect, so it lands before the browser paints; damping it would paint one frame of the viewport's
 * answer and then remount the drawer into the container's — precisely the remount `SETTLE_MS`
 * exists to prevent, and on every mount rather than only on a resize. The same applies to every
 * change of `element` IDENTITY, though `DrawerStack`'s node stays stable for the session.
 */
export function useIsWide(element: HTMLElement | null, delayMs = SETTLE_MS): boolean {
  const viewportWide = useIsWideViewport()
  // This is the container's answer, or null while there is nothing to measure.
  const [containerWide, setContainerWide] = useState<boolean | null>(null)
  const raw = containerWide ?? viewportWide
  const [stable, setStable] = useState(raw)

  useIsomorphicLayoutEffect(() => {
    // `ResizeObserver` is absent in jsdom and in the node lane.
    // Falling through to the viewport there gives the same graceful degradation `useMediaQuery` already gives us.
    if (!element || typeof ResizeObserver === 'undefined') {
      setContainerWide(null)

      return
    }

    // `offsetWidth`, NOT `getBoundingClientRect().width`: the rect is the TRANSFORMED box and the
    // observer's `borderBoxSize` is the untransformed layout box, so under a host that scales an
    // ancestor the two disagree and seeding from the rect would flip the interaction model on the
    // first unrelated resize. A widget scaled to half size still lays out in its own CSS pixels.
    const seed = element.offsetWidth >= WIDE_MIN_PX

    setContainerWide(seed)
    // This also seeds past the damper, so the first paint is already correct.
    setStable(seed)

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]

      if (!entry) return
      // `borderBoxSize` to match the seed's `offsetWidth`; `contentRect` would move the crossing by
      // whatever padding the element carries. It is spec-correct despite `observe()`'s default
      // content-box option, which chooses when a notification FIRES, not which sizes it reports.
      // The fallback reintroduces the mismatch, accepted because the observed node has no padding.
      const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width

      setContainerWide(width >= WIDE_MIN_PX)
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [element])

  // This is one damper over both sources.
  // So a viewport crossing in map mode damps exactly as it did before this hook existed.
  useEffect(() => {
    if (raw === stable) return

    const timer = setTimeout(() => setStable(raw), delayMs)

    return () => clearTimeout(timer)
  }, [raw, stable, delayMs])

  return stable
}

/**
 * This is the measured answer, shared with the subtree.
 *
 * One owner measures it: on a map, `MapboxControllerProvider`, which wraps the map and `DrawerStack` alike and measures the frame both sit in; map-less, `DrawerStack`, which renders the widget's layout root and needs the answer before it can choose a direction.
 * So descendants read it from here, instead of each mounting an observer of their own.
 * More importantly, this means they cannot disagree with the drawer they are rendered inside.
 * `null` means nobody is measuring, which is how a Storybook story or a bare unit render behaves.
 * They fall back to the viewport, exactly as they did before this existed.
 */
export const WidgetWidthContext = createContext<boolean | null>(null)

/** This reads the widget's own width class. See `WidgetWidthContext` for the no-provider case. */
export function useIsWideWidget(): boolean {
  const provided = useContext(WidgetWidthContext)
  // This reads the raw viewport, instead of `useIsWide(null)`, which would give the same answer through two effects and a timer.
  // Damping exists to stop the drawer REMOUNTING on a width that has not settled.
  // Nothing reading this outside a provider remounts on it, so the fallback path has nothing to damp, and paying for it on every consumer buys nothing.
  // This call runs unconditionally, for hook order. With no provider above, this IS the answer.
  const fallback = useIsWideViewport()

  return provided ?? fallback
}
