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

// A drawer built on vaul (see issue #30). It uses a tailwind-variants slot set,
// portaled into the themed widget root through `overlayContainer()`. It is
// non-modal by default, so the map and content behind it stay interactive. The
// pinned `vaul@1.1.2` patch (see `patches/`) forwards `modal` to Radix. So
// non-modal is *truly* non-modal: no background `aria-hidden`, and no focus
// trap.
//
// `DrawerStack` renders a SINGLE drawer, holding the active (top) view. Parent
// views appear as static peek cards behind it, not real nested drawers.
// Direction is left at ≥md, and bottom on mobile. `snapPoints` are the mobile
// peek, third, and full ladder. A map-less atlas renders no drawer at all: its
// views sit in the inline embed's column, in `DrawerSlotsProvider mode="inline"`.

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
export type DrawerProps = Omit<VariantProps<typeof drawer>, 'mode'> & {
  /** Controlled open state. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Non-modal by default. The map and content behind it stay interactive. */
  modal?: boolean
  /** When false, the drawer cannot be closed by swipe, Esc, or clicking outside. */
  dismissible?: boolean
  /** Restricts dragging to the handle. When no handle renders (the left panel),
   *  this makes the drawer undraggable, but the close button still dismisses it. */
  handleOnly?: boolean
  /** Mobile snap points, e.g. `['96px', '336px', 0.97]`. */
  snapPoints?: (number | string)[]
  activeSnapPoint?: number | string | null
  setActiveSnapPoint?: (snapPoint: number | string | null) => void
  /** The portal target. The default is the theme root. */
  container?: HTMLElement | null
  /**
   * The box vaul measures snap points against. **This is not the same
   * question as `container`.** Conflating the two inverts the sheet. See the
   * note on `rootProps` below. Omit this prop to measure the window instead,
   * which is right for every mount outside a frame.
   */
  measureAgainst?: HTMLElement | null
  /**
   * Open already in place — at the active snap point, or fully open without snap points — with
   * no slide in from the edge. For a drawer that takes over from a stand-in already on screen, as
   * the main sheet takes over from the boot panel, a slide reads as the panel arriving twice.
   * DrawerStack sets it in every form, so a panel never slides in. Later moves between snap
   * points still animate.
   */
  enterInPlace?: boolean
  children: ReactNode
}

/** The drawer root. Provides direction and slots to the DrawerContent subtree. */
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
    // ⚠ Vaul measures the CONTAINER when given one, and `window.innerHeight`
    // otherwise (`snapPointsOffset`, vaul dist). Passing one is what makes a
    // fractional snap point correct inside the expanded dialog, which starts
    // below the host's header and so is shorter than the window. Without
    // this prop, the near-full snap sat that far out, and the sheet overran
    // the clip edge.
    //
    // ⚠ **But it must be a box, and the portal target is not always one.**
    // This code briefly passed `container`, the element this drawer portals
    // into, on the reasoning that measuring the box it renders in cannot be
    // wrong. Embedded, that element is the theme root, which is `display:
    // contents` (`Widget.tsx`) and therefore measures **0×0**. Standalone, it
    // is `<html>`, which in map mode holds nothing but `position: fixed`
    // children, and measured **195px against an 844px viewport**. Every snap
    // offset is `containerSize.height - height`. So at zero, the ladder
    // `['80px','300px',0.97]` becomes `[-80,-300,0]` instead of
    // `[764,544,25]`. The sheet then translates UP off the bottom and covers
    // the top of the screen. That is the default phone experience of a map
    // embed, and lint, typecheck, and all 1263 unit specs stayed green
    // through it.
    //
    // So the measurement box is its own prop. `DrawerStack` supplies
    // `frameElement()`: the expanded dialog. It supplies `undefined` wherever
    // there is no frame, and that is where vaul's own `window.innerHeight` is
    // correct.
    container: measureAgainst ?? undefined,
    direction,
    dismissible,
    handleOnly,
    modal,
    // ⚠ Off on iOS and inside a native app. Vaul's handling writes the sheet's `bottom` and
    // `height` from the keyboard height plus the active snap offset, and toggles a flag on each
    // large viewport change to track whether the keyboard is open.
    // - iOS: the flag goes out of step after the first close, so the next focus threw the sheet
    //   off the top and closing left a sheet-shaped ghost over the map (iOS 18.5 and 26.3).
    // - An Android app shrinks its whole WebView, so the window is already clear of the keyboard,
    //   and the same arithmetic walked the sheet off the top (Android 16, `sheet.spec.ts`).
    // Anywhere else a keyboard shrinks only the visual viewport, and nothing but this lifts a
    // focused field clear of it. The flag also gates vaul's iOS-only `usePreventScroll`.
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
   * Escape, before vaul acts on it.
   *
   * Forwarded to the underlying Radix dialog, which delivers the key to the TOPMOST
   * dismissable layer only — a drawer is always that layer, so nothing outside it can see
   * Escape while it is open. `preventDefault()` stops vaul dismissing and hands the key to
   * this handler instead, which is the only way anything containing the drawer can ever
   * receive it (issue #161).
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
  // Once the body scrolls, its content slides under the opaque header, and
  // the two blend into one another. A soft inset shadow along the body's top
  // edge reads as "content continues up there". It shows only when something
  // IS above the fold, and it adds no permanent rule. Inset shadows paint
  // against the scroll container's own box, so this stays pinned to the seam
  // while the content moves. This is preferred over a hard border. It
  // appears progressively, and it works on both themes without a second
  // colour token.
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
   * Pins the footer to the VIEWPORT bottom edge of a snap-point bottom sheet.
   * The sheet is a full-height panel vaul translates down by the snap offset,
   * so the footer cancels that translate by offsetting the same distance from
   * the sheet's own bottom edge. DrawerStack mirrors it onto `--sy-sheet-top`
   * every frame. Content scrolls under the footer, and the body's slot clears
   * it.
   *
   * ⚠ `fixed`, not `absolute`, and the sheet's `pb-[calc(var(--sy-frame-h)*0.03)]`
   * is why. The cancellation only holds while the offset is measured from the
   * sheet's own box, and `absolute` resolves against the nearest POSITIONED
   * ancestor — the sheet's content box at best, 3% short. Measured at 390×844 on a deployed preview: the bar
   * sat at 818.69 rather than 844, with the body showing through the gap
   * (#320). `fixed` resolves against the nearest ancestor with a transform,
   * and that is the sheet itself, whatever DrawerStack nests in between.
   *
   * ⚠ That slot clears the CONTENT, and nothing more. Keeping FOCUS off the bar
   * takes the body's own `scroll-padding-bottom` at the published height
   * (`STICKY_FOOTER_CLEARANCE`, #326). The sheet pads its bottom by
   * `--sy-sheet-top`, so the body already ends where the bar paints.
   *
   * Inline, where there is no sheet, it sticks to the bottom of the screen instead, in the page's
   * own flow, for as long as its view is on screen. In flow, it needs no clearance.
   */
  sticky?: boolean
}) {
  const { slots, mode } = useDrawerSlots()
  const pinned = sticky && mode !== 'inline'
  const stuck = sticky && mode === 'inline'
  const ref = useRef<HTMLDivElement>(null)

  // The body clears this footer by its own trailing length, and no caller can
  // hard-code it: across EventView's resolver states alone the bar measured
  // 65px to 197.5px at 390×844, and a translated label moves it again. A
  // constant was wrong in both directions — dead space under a short bar, the
  // end of the content still buried under a tall one. So the footer publishes
  // its own height, on its PARENT, which is the view's crossfade layer (#312)
  // rather than the sheet. Publishing on the sheet instead would scope one
  // value to both layers, and the outgoing layer's cleanup would then blank the
  // incoming footer's value mid-fade.
  //
  // ⚠ The contract that buys: a `sticky` footer's parent must also contain the
  // body it clears. Anywhere it does not, the clearance silently resolves to
  // its `0px` fallback and the content ends under the bar.
  //
  // `borderBoxSize` is the untransformed box, so the collapsed sheet's
  // `translate-y-full` cannot report a different one.
  useEffect(() => {
    const el = ref.current
    const layer = el?.parentElement

    if (!pinned || !el || !layer || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(([entry]) => {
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
