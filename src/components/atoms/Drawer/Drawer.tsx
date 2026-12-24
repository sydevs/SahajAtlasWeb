import {
  type CSSProperties,
  type ReactNode,
  type Ref,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Drawer as Vaul } from 'vaul'

import { RESULTS_BAND, drawer, inPlaceTransform } from './drawer-style'
import { useSheetDragClaim } from './sheet-touch'

import { isIOS } from '@/lib/platform'
import { type VariantProps } from '@/styles/tv'
import { useInNativeHost } from '@/hooks/use-native-host'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'
import { overlayContainer } from '@/lib/overlay'

// A drawer built on vaul (issue #30), portaled into the themed widget root through
// `overlayContainer()` and non-modal by default, so the map and content behind it stay
// interactive — *truly* non-modal, with no background `aria-hidden` and no focus trap, since the
// pinned `vaul@1.1.2` patch forwards `modal` to Radix. A map-less atlas renders no drawer at all.

export type DrawerDirection = 'left' | 'right' | 'top' | 'bottom'

type DrawerSlots = ReturnType<typeof drawer>

type DrawerMode = 'anchored' | 'inline'

type DrawerCtx = {
  slots: DrawerSlots
  direction: DrawerDirection
  mode: DrawerMode
  wide?: boolean
  // The portal target for a real drawer.
  container?: HTMLElement | null
  // Where the panel starts before vaul places it (`enterInPlace`); absent means off screen.
  initialTransform?: string
}

const DrawerContext = createContext<DrawerCtx>({
  slots: drawer({ direction: 'bottom' }),
  direction: 'bottom',
  mode: 'anchored',
})

const useDrawerSlots = () => useContext(DrawerContext)

/**
 * `inline` in the inline embed's column, where the views sit in the page's flow; `anchored` in a
 * real drawer. For a decision CSS cannot make from the slots, such as how many lines a loading
 * title takes in a column wider than a panel.
 */
export const useDrawerMode = (): DrawerMode => useDrawerSlots().mode

// A real drawer is anchored. `inline` is a surface with no drawer at all, reached only through
// `DrawerSlotsProvider`.
type DrawerVariants = Omit<VariantProps<typeof drawer>, 'mode'>

export type DrawerProps = DrawerVariants & {
  /** The edge the drawer opens from. */
  direction?: DrawerVariants['direction']
  /** Draws a full-width surface, such as the calendar, in place of the 384px left panel. */
  wide?: DrawerVariants['wide']
  /** Controlled open state. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Whether it blocks the content behind it, which is otherwise left interactive. */
  modal?: boolean
  /** Whether swipe, Esc or a click outside can close it. */
  dismissible?: boolean
  /** Restricts dragging to the handle. With no handle (the left panel), nothing drags it. */
  handleOnly?: boolean
  /** The heights a bottom sheet rests at, such as `['96px', '336px', 0.97]`. */
  snapPoints?: (number | string)[]
  /** The snap point the sheet rests at. Pair it with `setActiveSnapPoint`. */
  activeSnapPoint?: number | string | null
  /** Called with the snap point the visitor drags the sheet to. */
  setActiveSnapPoint?: (snapPoint: number | string | null) => void
  /** The element it portals into. The default is `overlayContainer()`. */
  container?: HTMLElement | null
  /**
   * The box vaul measures snap points against, which is not `container`: conflating the two
   * inverts the sheet. See the note on `rootProps` below. Omit it to measure the window.
   */
  measureAgainst?: HTMLElement | null
  /**
   * Opens already in place, with no slide in from the edge, for a drawer taking over from a
   * stand-in already on screen. Later moves between snap points still animate.
   */
  enterInPlace?: boolean
  children: ReactNode
}

// ⚠ `direction` and `wide` repeat `drawer`'s own `defaultVariants`, which `Skeleton` and
// `BootFallback` still rely on; `mode` is set here, never by a caller.
/**
 * The drawer root: a panel over the map, a fixed left panel on a wide screen and a bottom
 * sheet on a phone. It is non-modal, so the map behind it stays interactive. Compose
 * `DrawerContent` with a `DrawerHeader`, `DrawerBody` and `DrawerFooter` inside it. For a
 * blocking dialog that needs an answer, use `Modal`; for a small panel anchored to a control,
 * use `Popover`.
 */
export function Drawer({
  open,
  onOpenChange,
  direction = 'bottom',
  modal = false,
  dismissible = true,
  handleOnly = false,
  wide = false,
  snapPoints,
  activeSnapPoint,
  setActiveSnapPoint,
  container,
  measureAgainst,
  enterInPlace = false,
  children,
}: DrawerProps) {
  const inNativeHost = useInNativeHost()
  const slots = drawer({ direction, mode: 'anchored', wide })
  const initialTransform = enterInPlace
    ? inPlaceTransform(snapPoints ? (activeSnapPoint ?? snapPoints[0]) : undefined)
    : undefined

  // This passes the snap props unconditionally. `undefined` means no snap
  // points. This lets the WithFadeFrom/WithoutFadeFrom discriminated union
  // resolve cleanly.
  const rootProps = {
    // ⚠ Vaul measures the CONTAINER when given one and `window.innerHeight` otherwise, so only
    // passing one makes a fractional snap point correct inside the expanded dialog, which starts
    // below the host's header. ⚠ But it must be that BOX, and the portal target is not: outside a
    // frame it spans the window, and `<html>` measured 195px of an 844px viewport (#161).
    container: measureAgainst ?? undefined,
    direction,
    dismissible,
    handleOnly,
    modal,
    // ⚠ Off on iOS and in a native app, where vaul's keyboard arithmetic — the sheet's
    // `bottom`/`height` from keyboard height plus snap offset — walked the sheet off the top:
    // iOS's flag desyncs after one close (18.5, 26.3), an Android app's WebView is already clear
    // (Android 16, `sheet.spec.ts`). On elsewhere: nothing else lifts a focused field clear of it.
    repositionInputs: !isIOS() && !inNativeHost,
    open,
    onOpenChange,
    snapPoints,
    activeSnapPoint,
    setActiveSnapPoint,
    children,
  }

  return (
    <DrawerContext.Provider
      value={{
        slots,
        direction: direction ?? 'bottom',
        mode: 'anchored',
        wide,
        container,
        initialTransform,
      }}
    >
      <Vaul.Root {...rootProps} />
    </DrawerContext.Provider>
  )
}

/**
 * Establishes the drawer slot context (the header/body/footer padding for a given
 * mode plus direction) WITHOUT a vaul root, so a view's `Drawer*` subtree can be
 * previewed outside a real drawer (the story harness) with the SAME chrome the app
 * renders. The app itself always goes through `<Drawer>`/`<DrawerContent>`. This is
 * only for rendering the inner content standalone, and for the inline embed's column.
 */
export function DrawerSlotsProvider({
  mode = 'anchored',
  direction = 'bottom',
  children,
}: {
  mode?: DrawerMode
  direction?: DrawerDirection
  children: ReactNode
}) {
  return (
    <DrawerContext.Provider value={{ slots: drawer({ direction, mode }), direction, mode }}>
      {children}
    </DrawerContext.Provider>
  )
}

export type DrawerContentProps = {
  /** The accessible name for the dialog. Radix requires one. It renders sr-only. */
  'aria-label': string
  children: ReactNode
  className?: string
  /** Shows the drag handle. Defaults to true for bottom sheets. */
  handle?: boolean
  /**
   * Escape, before vaul acts on it. Radix delivers the key to the TOPMOST dismissable layer only,
   * and a drawer is always that layer, so `preventDefault()` stopping vaul's dismiss is the only
   * way anything containing the drawer can ever receive it (issue #161).
   */
  onEscapeKeyDown?: (event: KeyboardEvent) => void
}

/** The portaled, positioned drawer panel. Compose Header/Body/Footer inside. */
export function DrawerContent({
  'aria-label': ariaLabel,
  children,
  className,
  handle,
  onEscapeKeyDown,
}: DrawerContentProps) {
  const { slots, direction, mode, wide, container, initialTransform } = useDrawerSlots()
  // State, not a ref: the portal mounts the panel a pass after this component does.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)

  useSheetDragClaim(direction === 'bottom' ? panel : null)

  // The floating panel is as tall as its view, so its height changes as the content does.
  // CSS cannot ease that: the height stays `auto` while only the content changes, so no
  // transition fires. Hence the Web Animations API, which neither `MotionConfig` nor
  // `vaul.css`'s reduced-motion block reaches — this reads the preference itself.
  const reduce = usePrefersReducedMotion()
  const eases = direction === 'left' && mode === 'anchored' && !wide && !reduce

  // A layout effect, so turning it off (the full-width calendar) disconnects the observer
  // before it can report that resize, which must not ease.
  useLayoutEffect(() => {
    if (!panel || !eases || typeof ResizeObserver === 'undefined') return

    // Seeded by the observer's first delivery, which every observed element gets.
    let last: number | undefined
    let ease: Animation | undefined
    const observer = new ResizeObserver(() => {
      // A resize mid-ease is skipped. The return to `auto` re-fires the observer, which
      // eases the rest from where this one stopped.
      if (ease?.playState === 'running') return

      const next = panel.offsetHeight

      if (last !== undefined && next !== last) {
        ease = panel.animate(
          { height: [`${last}px`, `${next}px`] },
          { duration: 200, easing: 'ease-out' },
        )
      }
      last = next
    })

    observer.observe(panel)

    return () => {
      observer.disconnect()
      ease?.cancel()
    }
  }, [panel, eases])

  const showHandle = handle ?? direction === 'bottom'
  // `undefined` means use the default themed root. An explicit `null` opts out.
  const target = container === undefined ? overlayContainer() : container

  return (
    <Vaul.Portal container={target ?? undefined}>
      <Vaul.Content
        ref={setPanel}
        aria-describedby={undefined}
        className={slots.content({ className })}
        style={
          initialTransform
            ? ({ '--initial-transform': initialTransform } as CSSProperties)
            : undefined
        }
        onEscapeKeyDown={onEscapeKeyDown}
      >
        {/* One Radix title, sr-only. The visible header, if any, is a separate
            child. So this never renders two <Dialog.Title>s. */}
        <Vaul.Title className="sr-only">{ariaLabel}</Vaul.Title>
        {showHandle && <Vaul.Handle className={slots.handle()} />}
        {children}
      </Vaul.Content>
    </Vaul.Portal>
  )
}

export function DrawerHeader({ children, className }: { children: ReactNode; className?: string }) {
  const { slots } = useDrawerSlots()

  return (
    <div className={slots.header({ className })} data-band="header">
      {children}
    </div>
  )
}

/**
 * A fixed controls band between the header and the scrolling body, for
 * controls that act on the content below, not on the drawer itself. This sits
 * outside the scroll container on purpose. Placed inside, a toolbar would
 * scroll away exactly when a long list makes it useful.
 */
export function DrawerToolbar({
  children,
  className,
  field = false,
}: {
  children: ReactNode
  className?: string
  /**
   * The band holds a `SearchField` and nothing else, so it carries the header's inset and marks
   * itself as the band the suggestion list runs to.
   */
  field?: boolean
}) {
  const { slots } = useDrawerSlots()

  return (
    <div
      className={slots.toolbar({
        className: `${field ? `${RESULTS_BAND} px-gutter pb-2` : ''} ${className ?? ''}`,
      })}
      data-band="toolbar"
      data-sy-field={field || undefined}
    >
      {children}
    </div>
  )
}

export function DrawerBody({
  children,
  className,
  fitSheet = false,
  ref,
}: {
  children: ReactNode
  className?: string
  /** Marks the body whose content a phone sheet sizes itself to (`use-fit-snap.ts`). */
  fitSheet?: boolean
  /** The scrolling element, for a view that moves its own scroll (a step that opens at its top). */
  ref?: Ref<HTMLDivElement>
}) {
  const { slots } = useDrawerSlots()
  // Once the body scrolls, its content slides under the opaque header and the two blend. A soft
  // inset shadow on the body's top edge reads as "content continues up there", and only while
  // something IS above the fold. Inset shadows paint against the scroll container's own box, so
  // it stays pinned to the seam as the content moves, with no permanent rule and no new token.
  const [scrolled, setScrolled] = useState(false)

  return (
    <div
      ref={ref}
      className={slots.body({
        className: `${scrolled ? 'shadow-[inset_0_7px_6px_-7px_rgb(0_0_0/0.25)]' : ''} ${className ?? ''}`,
      })}
      data-band="body"
      data-sheet-fit={fitSheet || undefined}
      onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 0)}
    >
      {children}
    </div>
  )
}

export function DrawerFooter({
  children,
  className,
  sticky = false,
}: {
  children: ReactNode
  className?: string
  /**
   * Pins the footer to the VIEWPORT bottom edge of a snap-point bottom sheet: it cancels vaul's
   * translate of the full-height sheet by offsetting the same distance from the sheet's own
   * bottom edge (`--sy-sheet-top`, mirrored every frame by DrawerStack). ⚠ The body slot clears
   * the CONTENT only; FOCUS takes `STICKY_FOOTER_CLEARANCE` (#326). Inline, nothing is needed.
   */
  sticky?: boolean
}) {
  const { slots, mode } = useDrawerSlots()
  // ⚠ `fixed`, not `absolute`: that cancellation holds only while the offset is measured from the
  // sheet's own box, and `absolute` takes the nearest POSITIONED ancestor — the sheet's content
  // box at best, 3% short, measured at 390×844 on a deployed preview as 818.69 against 844
  // (#320). `fixed` takes the nearest transformed ancestor, the sheet, whatever nests between.
  const pinned = sticky && mode !== 'inline'
  const stuck = sticky && mode === 'inline'
  const ref = useRef<HTMLDivElement>(null)

  // No caller can hard-code the clearance: across EventView's resolver states alone the bar
  // measured 65px to 197.5px at 390×844, and a translated label moves it again. So the footer
  // publishes its own height on its PARENT, the view's crossfade layer (#312) — on the sheet, one
  // value would serve both layers and the outgoing cleanup would blank it mid-fade.
  useEffect(() => {
    const el = ref.current
    // ⚠ A `sticky` footer's parent must also contain the body it clears. Anywhere it does not,
    // the clearance silently resolves to its `0px` fallback and the content ends under the bar.
    const layer = el?.parentElement

    if (!pinned || !el || !layer || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(([entry]) => {
      // `borderBoxSize` is the untransformed box, so the collapsed sheet's `translate-y-full`
      // cannot report a different one.
      const height = entry?.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight

      layer.style.setProperty('--sy-footer-h', `${height}px`)
    })

    observer.observe(el)

    return () => {
      observer.disconnect()
      layer.style.removeProperty('--sy-footer-h')
    }
  }, [pinned])

  return (
    <div
      ref={ref}
      className={slots.footer({
        className: `${pinned ? 'fixed inset-x-0 bottom-[var(--sy-sheet-top,0px)] z-10 bg-background' : ''} ${stuck ? 'sticky bottom-0 z-10 bg-(--sy-surface,var(--color-background))' : ''} ${className ?? ''}`,
      })}
    >
      {children}
      {/* `viewport-fit=cover` (index.html) runs the layout viewport under the
          home indicator, so a bar flush with it puts its control in the gesture
          area. The spacer carries the inset rather than the footer's padding,
          which a caller's own `py-*` would merge away. */}
      {(pinned || stuck) && <div className="h-[env(safe-area-inset-bottom)]" />}
    </div>
  )
}

/** Wraps a control so activating it closes the drawer (vaul `Close`). */
export function DrawerClose({ children }: { children: ReactNode }) {
  return <Vaul.Close asChild>{children}</Vaul.Close>
}
