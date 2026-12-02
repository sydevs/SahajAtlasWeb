import {
  type CSSProperties,
  type ReactNode,
  Activity,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import * as Primitive from '@radix-ui/react-dialog'
import { m } from 'framer-motion'
import { useLocation, useNavigationType } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Expand } from 'lucide-react'
import clsx from 'clsx'

import { Button } from '@/components/atoms/Button'
import { eventQuery, regionsQuery } from '@/config/api'
import embed from '@/config/embed'
import { useWidgetMode } from '@/config/mode'
import { useHasRealPointer } from '@/config/responsive'
import { useReportModal } from '@/config/store'
import { LocalExpansionProvider, useExpansion } from '@/hooks/use-expansion'
import { usePaddingState } from '@/hooks/use-mapbox'
import { useLocale } from '@/hooks/use-locale'
import { usePlaceName } from '@/hooks/use-place-name'
import { useOpenerRestore } from '@/hooks/use-opener-restore'
import { useTheme } from '@/hooks/use-theme'
import { usePublishedNode } from '@/hooks/use-published-node'
import { fallbackUrl } from '@/lib/fallback-url'
import { publishFit } from '@/lib/readiness'
import { reportIntegrationWarning } from '@/lib/report'
import { setFrame, widgetOverlayContainer } from '@/lib/overlay'
import { resolveStack, type StackEntry } from '@/lib/shape/path'
import { DrawerStack } from '@/views/DrawerStack/DrawerStack'
import {
  type InterfaceProps,
  MapInterface,
  MapLayer,
  MapProviders,
  useInterfaceBoot,
} from '@/views/FullInterface'
import { type Box, MIN_INLINE_HEIGHT_PX, MIN_INLINE_WIDTH_PX } from '@/views/InlineEmbedView/fit'
import { headingPlace, namesPagePlace } from '@/views/InlineEmbedView/heading-place'
import { FilterMenus, FilterSideButton, FilterSidePanel } from '@/components/organisms/FilterMenus'
import {
  InlineAboveProvider,
  InlineAsideProvider,
  InlineToolsProvider,
} from '@/hooks/use-inline-aside'
import {
  hostElement,
  pageHasHeading,
  useGrowHost,
  useHeaderOffset,
  useHostSurface,
  useTooSmall,
} from '@/views/InlineEmbedView/host-page'

/**
 * What every embed is on load: the atlas in the host's own page. A heading names the place,
 * the top view's content runs down the left in the page's flow, and a square map stays in view
 * beside it. "Expand map" opens the map-first interface in a modal over the page, below the
 * host's header; "Close map" brings the visitor back to where they were.
 *
 * **This is a view, not a component, because it is a whole screen** — the alternative to the
 * map-first `FullInterface`, chosen once at mount by the entry.
 *
 * **The dialog lives here, rather than in `atoms/`.** It publishes itself as the app's portal
 * target, needs `contain: layout` because this app's interface is fixed-positioned throughout,
 * and has exactly one caller. `Modal` is the generic dialog atom.
 */

// ===== THE HEADING ===== //

/**
 * "Free meditation classes in London": the place the route is in (`headingPlace`), or the
 * world's own title. On a class and its sign-up, the class's own name in its town instead
 * ("Friday Morning Meditation in Cambridge"), so the page has one title for it; a venue keeps its own name as the panel's smaller heading below. On a
 * calendar, the calendar of its place ("Upcoming free meditation classes in London"), which the
 * view's own title gives way to. It is the page's main heading only where the host's page has
 * none of its own. `heading=false` drops it while it names the place the host's page titles itself
 * (`namesPagePlace`), never a class's or a calendar's.
 */
export function PlaceHeading() {
  const { t, countryName, locale } = useLocale()
  const { pathname, search } = useLocation()
  const { data: tree } = useQuery(regionsQuery())
  const stack = resolveStack(pathname)
  const classId = stack.filter((entry) => entry.kind === 'event').at(-1)
  const calendar = stack.some((entry) => entry.kind === 'calendar')
  // The calendar's place rides in its filters, not its path.
  const calendarPlace = usePlaceName(calendar ? new URLSearchParams(search).get('region') : null)
  const { data: event } = useQuery({
    ...eventQuery(classId?.kind === 'event' ? classId.id : 0, locale),
    enabled: classId?.kind === 'event',
  })
  const [Heading] = useState<'h1' | 'h2'>(() => (pageHasHeading(hostElement()) ? 'h2' : 'h1'))

  const place = useMemo(
    () => headingPlace(pathname, tree, countryName),
    [pathname, tree, countryName],
  )

  if (
    !embed.config.heading &&
    !classId &&
    !calendar &&
    namesPagePlace(pathname, embed.config.pageRoute, tree, countryName)
  ) {
    return null
  }

  return (
    <Heading className="min-w-0 text-2xl font-semibold">
      {calendar
        ? calendarPlace
          ? t('calendar.place_title', { place: calendarPlace })
          : t('calendar.page_title')
        : classId && event
          ? place
            ? t('event.display.title_in_place', { title: event.title, place })
            : event.title
          : place
            ? t('countries.place_title', { place })
            : t('countries.title')}
    </Heading>
  )
}

// ===== THE DIALOG IT OPENS ===== //

// ⚠ **The dialog stacks in the HOST's stacking context**, so it must outrank its chrome. It
// starts below the host's header rather than over it, which is what keeps that header in view.
// Below the int32 maximum, so a host layer can still win.
const aboveHost = 'z-[2147483000]'
// `contain: layout` makes the dialog the containing block for the interface's fixed layer.
// ⚠ Clip, never hidden — `components/AGENTS.md` carries why (#326).
const contentClass = `fixed inset-x-0 bottom-0 ${aboveHost} overflow-clip bg-background text-foreground outline-none [contain:layout]`

/**
 * The map-first interface, over the host's page below its header.
 *
 * ⚠ **`contain: layout` is load-bearing, not an optimisation.** Everything rendered inside —
 * the map canvas, every drawer, "Close map" — is `position: fixed`, and without it
 * they would resolve against the viewport and paint over the host's header.
 *
 * ⚠ That is the exact property `src/components/AGENTS.md` forbids on the SCOPE ROOT, for the
 * same mechanism pointed the other way. Do not move it up the tree.
 *
 * **Radix owns the behaviour**: the focus trap, `aria-modal`, Escape, the host page's scroll
 * lock — via `Primitive.Overlay`, where `react-remove-scroll` lives — and dismissal by pointer
 * outside, which includes the host's header.
 *
 * **Escape reaches the topmost layer, which may not be this one.** A vaul drawer inside is a
 * Radix dialog too, so it takes the key first, and `DrawerStack`'s `onEscapeKeyDown` closes this
 * map from there, as its "Close map" button does.
 *
 * **Every portal in the app redirects inside it while it is open** (`setFrame`), because a
 * modal traps focus in its own content and hides everything else from assistive technology.
 */
function ExpandedDialog({ children }: { children: ReactNode }) {
  const { t } = useLocale()
  const { expanded: open, collapse } = useExpansion()
  // Read when the map opens, not at mount: a header can scroll away, or wrap to two lines.
  const top = useHeaderOffset(hostElement(), 'now', open)
  // Published as the widget's frame, and the children wait for it — `usePublishedNode`
  // carries the timing argument.
  //
  // The extra `contentRef` is this component's own: `onOpenAutoFocus` below reads the node
  // synchronously from a callback that must not re-subscribe when it changes. The same node
  // goes to `useOpenerRestore`, which needs it to tell this dialog's panel from the control
  // that opened it.
  const { node, adopt: adoptFrame } = usePublishedNode<HTMLDivElement>(setFrame)
  const { adoptContent, restoreFocus } = useOpenerRestore<HTMLDivElement>(open)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const adopt = useCallback(
    (element: HTMLDivElement | null) => {
      contentRef.current = element
      adoptContent(element)
      adoptFrame(element)
    },
    [adoptContent, adoptFrame],
  )

  return (
    <Primitive.Root
      open={open}
      onOpenChange={(next) => {
        if (next) return

        // `ReportIssueModal` is mounted OUTSIDE this branch but portals through
        // `overlayContainer()`, which is this dialog while it is open. Closing with the modal
        // up would leave it rendering into a detached node with its scroll lock still on.
        useReportModal.getState().closeReport()
        collapse()
      }}
    >
      {/* NOT `overlayContainer()`: that resolves to this dialog once it is open, and a portal
          cannot render into its own subtree. */}
      <Primitive.Portal container={widgetOverlayContainer()}>
        <Primitive.Overlay className={`fixed inset-x-0 bottom-0 ${aboveHost}`} style={{ top }} />
        {/* Radix warns unless the missing description is opted out of by name. */}
        <Primitive.Content
          asChild
          aria-describedby={undefined}
          onCloseAutoFocus={restoreFocus}
          // Focuses the container, not the first control inside it. Radix's default sends
          // focus to the first tabbable, announced with no word about what just opened.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            contentRef.current?.focus()
          }}
        >
          {/* Entry only. Animating the way out needs `forceMount`, which would keep the
              second map mounted while closed. Framer, rather than CSS, so `MotionConfig`
              covers it (`src/components/AGENTS.md`). */}
          <m.div
            ref={adopt}
            animate={{ opacity: 1 }}
            className={contentClass}
            data-sy-frame=""
            initial={{ opacity: 0 }}
            style={{ top }}
            transition={{ duration: 0.15 }}
          >
            {/* Not the widget's own name: the panel inside carries that one, and two nested
                dialogs with one name cannot be told apart (#533). */}
            <Primitive.Title className="sr-only">{t('common.a11y.expanded_map')}</Primitive.Title>
            {/* Held back until the ref above has published this node, so the first drawer
                portals inside the dialog rather than beside it. */}
            {node && children}
          </m.div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}

// ===== THE VIEW ===== //

/**
 * What "Expand map" does: opens the map over the page, or, where that cannot be, a page that fits
 * in a new tab. A frame cannot grow where it is — the standalone page framed, or a host page that
 * is itself framed — and a map-less atlas has no map of its own to expand.
 */
function useExpandMap(): { href: string } | { expand: () => void } {
  const { standalone, hasMap } = useWidgetMode()
  const { expand } = useExpansion()

  return standalone || !hasMap || embed.observed?.topLevel === false
    ? { href: fallbackUrl() }
    : { expand }
}

/**
 * In the inline map's bottom-left corner, placed by Mapbox as the map's one action (`MapAction`)
 * — physically left, since the wordmark holds the bottom right — or under the heading of an atlas
 * too small for its box.
 */
export function ExpandButton({ className }: { className?: string }) {
  const { t } = useLocale()
  const action = useExpandMap()
  const props = { className, radius: 'full', size: 'sm', variant: 'floating' } as const
  const label = (
    <>
      <Expand size={16} />
      {t('common.map.expand')}
    </>
  )

  // Two JSX branches, not a conditional `href`: `ButtonProps` is a discriminated union, so a
  // maybe-undefined href does not narrow into the anchor arm.
  return 'href' in action ? (
    <Button {...props} href={action.href} target="_blank">
      {label}
    </Button>
  ) : (
    <Button {...props} onClick={action.expand}>
      {label}
    </Button>
  )
}

/**
 * The inline map. With a mouse it is a map like any other, pins and all, except that the wheel
 * scrolls the page unless Ctrl or ⌘ is held. On a touch screen a finger on a map partway down a
 * page fights the page for every scroll, so there it is a still picture, and a tap anywhere does
 * what "Expand map" does: a map that looks tappable and does nothing reads as broken. The button
 * stays on both, and is the keyboard's way in to the still one.
 */
function InlineMap() {
  const action = useExpandMap()
  const pointer = useHasRealPointer()
  const corner = useContext(InlineMapCorner)
  const onTap = () => {
    if ('href' in action) window.open(action.href, '_blank', 'noopener')
    else action.expand()
  }

  return (
    <MapLayer
      action={<ExpandButton />}
      controls={corner}
      cooperative={pointer}
      onTap={pointer ? undefined : onTap}
    />
  )
}

/**
 * The inline embed's body: the page heading across the top, then the content column, and the
 * square map box beside it from
 * `--container-sy-cols` wide, measured on the widget rather than the window (#107). A narrower one
 * stacks a short map strip above the content, and it does not stick. `top` is the host header the
 * map sticks below.
 *
 * Side by side, a list gives the map 60% and a class takes 60% itself. Neither column goes under
 * 352px, so at the crossing (two of them and the gap) both start out even. With the filters open
 * beside the list, on the map (`SideFilters`) or in a column of their own after it, a list takes
 * 30%, from 288px to 400px, to give the map their room.
 *
 * The map's controls sit in a toolbar above it, not on it (under it, stacked): a list's Calendar
 * and the filter buttons, in their inline look (`FilterMenus fit`). A class, its sign-up and the
 * filters' own view have none.
 *
 * The view stories render one view in it, which is why it takes its content as children.
 */
const CLASS_VIEWS = new Set<string>(['event', 'register'] satisfies StackEntry['kind'][])
// The views with no toolbar above the map: the filters' own, which asks the same questions, and
// a class and its sign-up, which filter nothing.
const NO_FILTER_MENUS = new Set<string>(['filters', ...CLASS_VIEWS])
// The toolbar's distance above the map, `mt-3`.
const TOOLBAR_GAP = 12

// The side panel's 240px and its 16px inset from the map's edge (`w-[240px] end-4` below), which
// the camera's padding and the map's corners keep clear of.
const SIDE_PANEL_SPACE_PX = 256

/**
 * What the inline map's top-right corner holds above its credits: nothing, or the folded side
 * filters' Filters button. The map is the size container there, so it cannot ask the widget's
 * width in CSS; `InlineColumns` decides.
 */
const InlineMapCorner = createContext<ReactNode>(null)

/**
 * The filters open on the inline map's right side, where a page asks for them there
 * (`filters=side`) and the map is wide enough to spare them (`@min-sy-panel:`); narrower, the
 * toolbar's buttons stand in. The width is decided in CSS, so there is no first frame of the
 * wrong one, and read back off the panel's own box only to say whether it is on screen.
 *
 * The inline map's controller writes no padding, since the store's margin-only default is its
 * padding, so this adds the panel's share while it shows and gives the default back. It mounts
 * and unmounts with the inline map, so the expanded map's own padding is never overwritten.
 */
function SideFilters({
  onHide,
  hideRef,
}: {
  onHide: () => void
  hideRef: (node: HTMLButtonElement | null) => void
}) {
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)
  const shown = useHeight(panel) > 0

  useEffect(() => {
    if (!shown) return
    const base = usePaddingState.getInitialState().padding
    const { setPadding } = usePaddingState.getState()

    setPadding({ ...base, right: (base.right ?? 0) + SIDE_PANEL_SPACE_PX })

    return () => setPadding(base)
  }, [shown])

  return (
    <div
      ref={setPanel}
      // Above the curtain that frosts the canvas until the camera arrives, as Mapbox's corners are.
      className="absolute end-4 top-4 z-20 hidden max-h-[calc(100%-32px)] w-[240px] flex-col @min-sy-panel:flex"
    >
      <FilterSidePanel className="min-h-0" hideRef={hideRef} onHide={onHide} />
    </div>
  )
}

export function InlineColumns({
  heading,
  map,
  top = 0,
  children,
}: {
  heading: ReactNode
  map: ReactNode
  top?: number
  children: ReactNode
}) {
  const { hasMap } = useWidgetMode()
  const { pathname } = useLocation()
  // A class's own sign-up keeps its split, so opening it moves no column.
  const topKind = resolveStack(pathname).at(-1)?.kind
  const classPage = CLASS_VIEWS.has(topKind ?? '')
  const filtering = !NO_FILTER_MENUS.has(topKind ?? '')
  const layout = filtering ? embed.config.filters : 'buttons'
  // Every filter question open beside the list: on the map's right, or in a column after it.
  const sidePanel = layout !== 'buttons'
  const panelColumn = layout === 'column'
  const sideOnMap = sidePanel && !panelColumn
  // Folded, the side filters leave a Filters button in the map's corner to open them again. Held
  // here, so the fold outlives a class page, where the panel is not shown.
  const [folded, setFolded] = useState(false)
  // The control that folded or unfolded the panel goes with it, so the one that arrives in its
  // place takes the keyboard's focus.
  const refocus = useRef(false)
  const fold = (next: boolean) => {
    refocus.current = true
    setFolded(next)
  }
  const takeFocus = useCallback((node: HTMLButtonElement | null) => {
    if (!node || !refocus.current) return
    refocus.current = false
    node.focus()
  }, [])
  const [grid, setGrid] = useState<HTMLDivElement | null>(null)
  const [above, setAbove] = useState<HTMLDivElement | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const [aside, setAside] = useState<HTMLDivElement | null>(null)
  const [tools, setTools] = useState<HTMLDivElement | null>(null)
  const toolbarHeight = useHeight(toolbar)
  // What sits beside the square in the sticky column, which the square gives way to: the toolbar
  // and its gap where it shows, and the aside.
  const besideHeight = (toolbarHeight > 0 ? toolbarHeight + TOOLBAR_GAP : 0) + useHeight(aside)
  // Under the map only beside it: a narrow page stacks the map above the content, where a
  // class's Register pins to the screen's bottom and its actions follow its details instead.
  const sideBySide = useTwoColumns(grid)
  // The toolbar's row is on screen: a map, and no side filters wide enough to take its place
  // (`@min-sy-panel:hidden` below). Where it is not, a view's Calendar or List stays in its own
  // row, and the folded side filters leave their button on the map.
  const toolbarShown = useDisplayed(toolbar)
  const toolbarTarget = toolbarShown ? tools : null
  const inlineTools = useMemo(() => ({ toolbar: toolbarTarget }), [toolbarTarget])

  return (
    <div
      ref={setGrid}
      className={clsx(
        // The heading runs across the top, and the content and the toolbar start level under it.
        // ⚠ The rows' gap is the sticky search's own strip (`sticky-search`), which covers it and
        // nothing more: a taller strip painted over the heading's descenders.
        'grid gap-y-4 @min-sy-cols:gap-x-6',
        // The heading's row hugs it: a map column taller than the content would otherwise share
        // its spare height into that row, opening a gap under the heading.
        hasMap && '@min-sy-cols:grid-rows-[auto_1fr]',
        hasMap &&
          (classPage
            ? '@min-sy-cols:grid-cols-[3fr_minmax(352px,2fr)]'
            : '@min-sy-cols:grid-cols-[minmax(352px,2fr)_3fr]'),
        // With the filters on the map, the list gives the map room to hold them: 30% of the
        // widget, between 288px and 400px. The calendar keeps its share for the month's grid.
        sidePanel &&
          topKind !== 'calendar' &&
          (panelColumn
            ? '@min-sy-panel:grid-cols-[clamp(288px,30%,400px)_1fr_calc(240px_+_var(--spacing-gutter))]'
            : '@min-sy-panel:grid-cols-[clamp(288px,30%,400px)_1fr]'),
        panelColumn &&
          topKind === 'calendar' &&
          '@min-sy-panel:grid-cols-[minmax(352px,2fr)_3fr_calc(240px_+_var(--spacing-gutter))]',
      )}
      style={{ '--sy-inline-top': `${top}px` } as CSSProperties}
    >
      <div className="col-span-full min-w-0">
        <div ref={setAbove} className="px-gutter empty:hidden" />
        {heading}
      </div>
      {hasMap && (
        <div className="px-gutter @min-sy-cols:col-start-2 @min-sy-cols:row-start-2 @min-sy-cols:ps-0">
          <div
            // The toolbar, the map and what the view puts under it stick together. The square is
            // capped to what fits below the header beside them, so all of it stays in view. With
            // the filters on it, the map keeps its column's width instead and only its height is
            // capped: a narrower square would open a gap beside the list. Stacked, the toolbar
            // follows the map strip instead, next to the list it narrows.
            className={clsx(
              'flex flex-col @min-sy-cols:sticky @min-sy-cols:top-[calc(var(--sy-inline-top,0px)+16px)] @min-sy-cols:ms-auto @min-sy-cols:block @min-sy-cols:max-w-[calc(100vh-var(--sy-inline-top,0px)-32px-var(--sy-beside-h,0px))]',
              sidePanel && '@min-sy-panel:max-w-none',
            )}
            style={{ '--sy-beside-h': `${besideHeight}px` } as CSSProperties}
          >
            {/* Only on the views whose results it filters: a class, its sign-up and the filters'
                own view have nothing for it to hold. */}
            {filtering && (
              <div
                ref={setToolbar}
                // Where the side panel shows, it asks the filter questions itself, so the row has
                // nothing left to hold.
                className={clsx(
                  'order-last mt-3 @min-sy-cols:order-none @min-sy-cols:mt-0',
                  sidePanel && '@min-sy-panel:hidden',
                )}
              >
                {/* A view's own control leads it (`InlineTools`: a list's Calendar, the calendar's
                    List), then the filter buttons, on one line where they fit. One gap between
                    every control. */}
                <div className="flex items-start gap-2">
                  <div ref={setTools} className="flex shrink-0 empty:hidden" />
                  <FilterMenus fit />
                </div>
              </div>
            )}
            <div
              // ⚠ `contain: layout` makes this box the containing block for the canvas, which is
              // fixed. `transform-gpu` gives WebKit's compositor the same box to clip it to (#424).
              className={clsx(
                'relative h-[clamp(180px,33vh,320px)] transform-gpu overflow-clip rounded-2xl border border-divider [contain:layout] @min-sy-cols:aspect-square @min-sy-cols:h-auto',
                // Beside a list, under the toolbar's row where there is one.
                filtering && '@min-sy-cols:mt-3',
                // Mapbox's right-hand corners, the credits and the wordmark, move in beside it.
                sidePanel &&
                  // ⚠ `w-full`: with an auto width, the square carries the height cap over to the
                  // width and the map shrinks back into a smaller square.
                  '@min-sy-panel:mt-0 @min-sy-panel:max-h-[calc(100vh-var(--sy-inline-top,0px)-32px-var(--sy-beside-h,0px))] @min-sy-panel:w-full',
                sideOnMap && !folded && '@min-sy-panel:[--sy-map-end:256px]',
              )}
            >
              <InlineMapCorner
                // The toolbar's row leaves exactly where the panel would show.
                value={
                  sideOnMap &&
                  folded &&
                  !toolbarShown && <FilterSideButton ref={takeFocus} onShow={() => fold(false)} />
                }
              >
                {map}
              </InlineMapCorner>
              {map && sideOnMap && !folded && (
                <SideFilters hideRef={takeFocus} onHide={() => fold(true)} />
              )}
            </div>
            <div ref={setAside} className="flex flex-col gap-4 pt-4 empty:hidden" />
          </div>
        </div>
      )}
      {hasMap && panelColumn && (
        // Narrower than the panel's crossing, the toolbar's buttons stand in, as for `SideFilters`.
        <div className="hidden pe-gutter @min-sy-panel:col-start-3 @min-sy-panel:row-start-2 @min-sy-panel:block">
          <div className="sticky top-[calc(var(--sy-inline-top,0px)+16px)] flex max-h-[calc(100vh-var(--sy-inline-top,0px)-32px)] flex-col">
            <FilterSidePanel bare className="min-h-0" />
          </div>
        </div>
      )}
      {/* The page heading sets the width here, so the bands' own cap is lifted. */}
      <div
        // The place search is where a visitor says where, so it stays in view while the list
        // scrolls.
        className="sticky-search flex min-w-0 flex-col pt-2 [--sy-content-max:none] @min-sy-cols:col-start-1 @min-sy-cols:row-start-2 @min-sy-cols:pt-0"
      >
        <InlineAboveProvider value={above}>
          <InlineAsideProvider value={sideBySide ? aside : null}>
            <InlineToolsProvider value={inlineTools}>{children}</InlineToolsProvider>
          </InlineAsideProvider>
        </InlineAboveProvider>
      </div>
    </div>
  )
}

/**
 * Whether the grid lays out two columns, read off its computed tracks, so the answer is the
 * container query's own (`@min-sy-cols:`) rather than a second copy of its width.
 */
function useTwoColumns(grid: HTMLElement | null) {
  const [two, setTwo] = useState(false)

  useLayoutEffect(() => {
    if (!grid) return
    const read = () =>
      setTwo(getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length > 1)

    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)

    observer.observe(grid)

    return () => observer.disconnect()
  }, [grid])

  return two
}

/**
 * Whether an element is laid out at all, read in a layout effect so the first paint has the answer.
 * The toolbar's row leaves in CSS (`display: none`), which resizes it, so its own box is observed.
 */
function useDisplayed(element: HTMLElement | null) {
  const [shown, setShown] = useState(false)

  useLayoutEffect(() => {
    if (!element) return setShown(false)
    const read = () => setShown(element.getClientRects().length > 0)

    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)

    observer.observe(element)

    return () => observer.disconnect()
  }, [element])

  return shown
}

/** An element's height, kept current; 0 while it is absent or hidden. */
function useHeight(element: HTMLElement | null) {
  const [height, setHeight] = useState(0)

  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') return setHeight(0)
    const observer = new ResizeObserver(() =>
      setHeight(Math.round(element.getBoundingClientRect().height)),
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [element])

  return height
}

const tooSmallMessage = ({ width, height }: Box) =>
  `this embed has ${width}×${height}px, under the ${MIN_INLINE_WIDTH_PX}px width the atlas needs ` +
  `(and ${MIN_INLINE_HEIGHT_PX}px of height where the page cannot let it grow), so it shows only ` +
  'its heading and "Expand map". Give the element more room to show the classes — see ' +
  '"Sizing the element" in the embedding guide.'

/**
 * The inline box's surface: none of its own where the host's background shows through, with that
 * background named for what must cover scrolling rows (`--sy-surface`); the theme's own, rounded
 * and padded apart from the page, where the widget's text would not read on the host's.
 */
export function surfaceProps({ shows, surface }: { shows: boolean; surface?: string }) {
  return {
    className: shows ? undefined : 'rounded-2xl bg-background p-6',
    style: { '--sy-surface': surface } as CSSProperties,
  }
}

function InlineLayout() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const { hasMap } = useWidgetMode()
  const { expanded } = useExpansion()
  const host = useMemo(hostElement, [])
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  // Without a host element (the standalone page framed, a component library's story), the header
  // is looked for outside the widget's own box.
  const stickTop = useHeaderOffset(host ?? box, 'stuck')
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  const boxed = useGrowHost(host, content)
  const small = useTooSmall(box, boxed)
  const { theme } = useTheme()
  const surface = useHostSurface(box, theme)
  const heading = useRef<HTMLDivElement>(null)
  const lastPath = useRef(pathname)
  // Whether a navigation since the heading was last placed opened a view. A replace — the home
  // redirect, a filter — opens none, but one after a push in the expanded map must not hide it.
  const opened = useRef(false)
  const top = boxed ? 0 : stickTop
  // Behind the expanded map the content column is hidden, so the page keeps the height it had,
  // and the visitor keeps their place in it.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- measured once, at each opening
  const pinnedHeight = useMemo(() => (expanded ? content?.offsetHeight : undefined), [expanded])

  // Told to the verifier, and to whoever reads the host's console: they can give it the room.
  useEffect(() => {
    publishFit(small)
    if (small) reportIntegrationWarning(tooSmallMessage(small))
  }, [small])
  useEffect(() => () => publishFit(undefined), [])

  useEffect(() => {
    if (pathname !== lastPath.current && navigationType !== 'REPLACE') opened.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each path change is read once, with the navigation that made it
  }, [pathname])

  // A new view starts at its own top: opening a city from the bottom of a long list would
  // otherwise leave the visitor looking at the middle of the next page. A view reached in the
  // expanded map is waiting when it closes.
  useEffect(() => {
    if (pathname === lastPath.current || expanded) return
    lastPath.current = pathname
    if (!opened.current) return
    opened.current = false

    const element = heading.current

    if (element && element.getBoundingClientRect().top < top) element.scrollIntoView()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a navigation, or closing the map after one, is the only trigger
  }, [pathname, expanded])

  return (
    <>
      <div
        ref={setBox}
        className={clsx(
          // ⚠ `isolate`: the widget's own stacking context, so no z-index inside it — a sticky
          // band, a pressed toggle — can paint over the host page's own sticky header. No gutter:
          // the host's page pads its own content, and the widget's text lines up with the host's.
          '@container isolate w-full text-foreground [--spacing-gutter:0px]',
          surfaceProps(surface).className,
          boxed && 'h-full overflow-y-auto',
        )}
        style={surfaceProps(surface).style}
      >
        {small ? (
          // Too small to browse in: the place, and the way to an atlas that fits.
          <div ref={setContent} className="flex flex-col items-start gap-3">
            <PlaceHeading />
            <ExpandButton />
          </div>
        ) : (
          <div ref={setContent} style={{ minHeight: pinnedHeight }}>
            <MapProviders inline>
              <InlineColumns
                heading={
                  <div ref={heading} className="px-gutter" style={{ scrollMarginTop: top + 16 }}>
                    <PlaceHeading />
                  </div>
                }
                // The expanded dialog runs its own map, and two maps would fight over the one
                // camera-settled flag; this one comes back, and re-frames, on collapse.
                map={!expanded && <InlineMap />}
                top={top}
              >
                {/* Hidden while the expanded map shows the same view: its effects would frame a
                  map that is not there and write the stores the expanded one reads, and its
                  live regions would speak from behind the modal. Its state is kept for the way
                  back. */}
                <Activity mode={expanded ? 'hidden' : 'visible'}>
                  <DrawerStack inline />
                </Activity>
              </InlineColumns>
            </MapProviders>
          </div>
        )}
      </div>
      {hasMap && (
        <ExpandedDialog>
          <MapInterface />
        </ExpandedDialog>
      )}
    </>
  )
}

function InlineEmbedView(props: InterfaceProps) {
  useInterfaceBoot(props)

  return (
    <LocalExpansionProvider>
      <InlineLayout />
    </LocalExpansionProvider>
  )
}

export default InlineEmbedView
