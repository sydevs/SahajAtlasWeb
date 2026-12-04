import {
  type CSSProperties,
  type ReactNode,
  Activity,
  useCallback,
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
import { useElementHeight, useMeasured } from '@/hooks/use-measured'
import { useEventFilters } from '@/hooks/use-filters'
import { NO_BUTTONS } from '@/hooks/use-filter-buttons'
import { ShowMapButton } from '@/views/ShowMapButton'
import { useMapScrolledAway } from '@/views/InlineEmbedView/map-away'
import { usePublishedNode } from '@/hooks/use-published-node'
import { fallbackUrl } from '@/lib/fallback-url'
import { publishFit } from '@/lib/readiness'
import { reportIntegrationWarning } from '@/lib/report'
import { setFrame, widgetOverlayContainer } from '@/lib/overlay'
import { isOnlineResults } from '@/lib/shape/filters'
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
import { headingPlace } from '@/views/InlineEmbedView/heading-place'
import { FilterMenus, FilterSideButton, FilterSidePanel } from '@/components/organisms/FilterMenus'
import {
  InlineAboveProvider,
  InlineAsideProvider,
  InlineToolsProvider,
} from '@/hooks/use-inline-aside'
import {
  hostElement,
  hostHeading,
  useGrowHost,
  useHeaderOffset,
  useHostGutter,
  useTooSmall,
} from '@/views/InlineEmbedView/host-page'
import { useHostRamps, useHostSurface } from '@/views/InlineEmbedView/host-surface'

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
 * ("Friday Morning Meditation in Cambridge"), so the page has one title for it; a venue keeps its
 * own name as the panel's smaller heading below. On a calendar, the calendar of its place ("Upcoming free meditation classes in London"), which the
 * view's own title gives way to. It is the page's `h1` only where the host's page has none of its
 * own (`hostHeading`). Where it has one on screen, that one titles the view the widget opened on
 * (`initialView`), so the heading is left out there and is an `h2` everywhere else; a class and a
 * calendar keep theirs, which the host's title does not name. Where the host's is visually hidden,
 * ours is an `h2` that always shows, so the page still reads a title.
 */
export function PlaceHeading({ initialView }: { initialView?: string }) {
  const { t, countryName, locale } = useLocale()
  const { pathname, search } = useLocation()
  const { data: tree } = useQuery(regionsQuery())
  const stack = resolveStack(pathname)
  const top = stack.at(-1)
  const classId = stack.filter((entry) => entry.kind === 'event').at(-1)
  const calendar = stack.some((entry) => entry.kind === 'calendar')
  // The calendar's place rides in its filters, not its path.
  const filters = useEventFilters()
  // The first screen's "Online classes" row opens the results narrowed to online, with no place
  // searched; `<place>/online` is a place's own roll-up, its drawer title giving way to this.
  const onlineResults = top?.kind === 'search' && isOnlineResults(new URLSearchParams(search))
  const calendarPlace = usePlaceName(calendar ? filters.region : null)
  const { data: event } = useQuery({
    ...eventQuery(classId?.kind === 'event' ? classId.id : 0, locale),
    enabled: classId?.kind === 'event',
  })
  const [hostTitle] = useState(() => hostHeading(hostElement()))
  const Heading = hostTitle ? 'h2' : 'h1'

  const place = useMemo(
    () => headingPlace(pathname, tree, countryName),
    [pathname, tree, countryName],
  )

  if (hostTitle === 'seen' && pathname === initialView && !classId && !calendar) return null

  let title: string

  if (calendar) {
    title = calendarPlace
      ? t('calendar.place_title', { place: calendarPlace })
      : t('calendar.page_title')
  } else if (classId && event) {
    title = place ? t('event.display.title_in_place', { title: event.title, place }) : event.title
  } else if (onlineResults) {
    title = t('online.page_title')
  } else if (top?.kind === 'online') {
    title = place ? t('online.place_title', { place }) : t('online.page_title')
  } else {
    title = place ? t('countries.place_title', { place }) : t('countries.title')
  }

  return <Heading className="min-w-0 text-2xl font-semibold">{title}</Heading>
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
function ExpandedDialog({
  children,
  fallbackFocus,
}: {
  children: ReactNode
  /**
   * Where focus goes on close when the control that opened the map is gone: "Show map" unmounts
   * as the page scrolls back to the map strip it stood in for.
   */
  fallbackFocus: () => HTMLElement | null
}) {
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
          onCloseAutoFocus={(event) => {
            restoreFocus(event)
            if (event.defaultPrevented) return
            const fallback = fallbackFocus()

            if (!fallback) return
            event.preventDefault()
            fallback.focus({ preventScroll: true })
          }}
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
/** Opens the map over the page, or a new tab where the embed cannot expand (`useExpandMap`). */
const openExpanded = (action: ReturnType<typeof useExpandMap>) => {
  if ('href' in action) window.open(action.href, '_blank', 'noopener')
  else action.expand()
}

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
function InlineMap({ controls }: { controls: ReactNode }) {
  const action = useExpandMap()
  const pointer = useHasRealPointer()
  const onTap = () => openExpanded(action)

  return (
    <MapLayer
      inBox
      action={<ExpandButton />}
      addClass={false}
      controls={controls}
      cooperative={pointer}
      onTap={pointer ? undefined : onTap}
    />
  )
}

const CLASS_VIEWS = new Set<string>(['event', 'register', 'correct'] satisfies StackEntry['kind'][])

// The side panel's 240px and its 16px inset from the map's edge (`w-[240px] end-4` below), which
// the camera's padding and the map's corners keep clear of.
const SIDE_PANEL_SPACE_PX = 256

/**
 * The filters open on the inline map's right side, where a page asks for them there
 * (`filters=panel`) and the map is wide enough to spare them; narrower, the toolbar's buttons stand
 * in. Mounted only while it shows (`InlineColumns`), so its live counts are never taken off
 * screen.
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
  useEffect(() => {
    const base = usePaddingState.getInitialState().padding
    const { setPadding } = usePaddingState.getState()

    setPadding({ ...base, right: (base.right ?? 0) + SIDE_PANEL_SPACE_PX })

    return () => setPadding(base)
  }, [])

  return (
    // Above the curtain that frosts the canvas until the camera arrives, as Mapbox's corners are.
    <div className="absolute end-4 top-4 z-20 flex max-h-[calc(100%-32px)] w-[240px] flex-col">
      <FilterSidePanel hideRef={hideRef} onHide={onHide} />
    </div>
  )
}

/**
 * The inline embed's body: the page heading across the top, then the content column, and the
 * square map box beside it from `--container-sy-cols` wide, measured on the widget rather than the
 * window (#107). A narrower one stacks a short map strip above the content, and it does not stick.
 * `top` is the host header the map sticks below.
 *
 * Side by side, the map gets up to 60% beside a list and 40% beside a class, and no more than fits
 * on one screen (`--sy-map-cap`); the content takes the rest. Neither column goes under 352px, so
 * at the crossing (two of them and the gap) both start out even. With the filters open on the map
 * (`SideFilters`), a list takes 30%, from 288px to 400px, to give the map their room.
 *
 * The map's controls sit in a toolbar above it, not on it (under it, stacked): a list's Calendar
 * and the filter buttons, in their inline look (`FilterMenus fit`), on the views whose results
 * they filter (`NO_BUTTONS`).
 *
 * The view stories render one view in it, which is why it takes its content as children.
 */
export function InlineColumns({
  heading,
  map,
  top = 0,
  children,
}: {
  heading: ReactNode
  /**
   * The map column, given what its top-right corner holds above the credits: nothing, or the
   * folded side filters' Filters button. The map is the size container there, so it cannot ask
   * the widget's width in CSS, and only `InlineColumns` knows. `null` where there is no map.
   */
  map: ((corner: ReactNode) => ReactNode) | null
  top?: number
  children: ReactNode
}) {
  const { hasMap } = useWidgetMode()
  const { pathname } = useLocation()
  // A class's own sign-up and its correction keep its split, so opening either moves no column.
  const topKind = resolveStack(pathname).at(-1)?.kind
  const classPage = CLASS_VIEWS.has(topKind ?? '')
  const filtering = !NO_BUTTONS.has(topKind ?? '')
  const layout = hasMap && filtering ? embed.config.filters : 'buttons'
  // Every filter question open on the map's right.
  const sidePanel = layout === 'panel'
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

  // Ref callbacks run before effects: whatever arrived with the fold has had its focus, so a
  // later mount takes none.
  useEffect(() => {
    refocus.current = false
  }, [folded])

  const [grid, setGrid] = useState<HTMLDivElement | null>(null)
  const [headingRow, setHeadingRow] = useState<HTMLDivElement | null>(null)
  const [above, setAbove] = useState<HTMLDivElement | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const [aside, setAside] = useState<HTMLDivElement | null>(null)
  const [tools, setTools] = useState<HTMLDivElement | null>(null)
  const toolbarHeight = useElementHeight(toolbar)
  // ⚠ The aside arrives with the class, so its height may never reach the map's TRACK: the content
  // column would widen under the reader as the class loaded. It caps the square's height alone.
  const asideHeight = useElementHeight(aside)
  // Under the map only beside it: a narrow page stacks the map above the content, where a
  // class's Register pins to the screen's bottom and its actions follow its details instead.
  const sideBySide = useTwoColumns(grid)
  // The square also leaves room for the heading row, so the whole of it — "Expand map" included —
  // is on screen where the widget starts at the top of the page. Stacked, nothing reads it.
  const headingHeight = useElementHeight(hasMap && sideBySide ? headingRow : null)
  // One column only, on a list: "Show map" while the map strip has scrolled out of view above it
  // and until the list's foot comes on screen (`useMapScrolledAway`).
  const [mapBox, setMapBox] = useState<HTMLDivElement | null>(null)
  const [column, setColumn] = useState<HTMLDivElement | null>(null)
  const [columnEnd, setColumnEnd] = useState<HTMLDivElement | null>(null)
  const mapAway = useMapScrolledAway(
    mapBox,
    column,
    columnEnd,
    top,
    hasMap && filtering && !sideBySide,
  )
  const expandMap = useExpandMap()
  // The toolbar's row is laid out: a view it filters, and no side panel wide enough to take its
  // place (`@min-sy-panel:hidden` below). Where it is not, a view's Calendar or List stays in its
  // own row, and a side layout's panel shows instead.
  const toolbarShown = toolbarHeight > 0
  const panelShown = sidePanel && !toolbarShown

  return (
    <div
      ref={setGrid}
      className={clsx(
        // The heading runs across the top, and the content and the toolbar start level under it.
        // ⚠ The rows' gap is the sticky search's own strip (`sticky-search`), which covers it and
        // nothing more: a taller strip painted over the heading's descenders.
        // The columns' gap is kept small: a list row's own 12px inset (`ListRow`) already holds
        // its text off the map.
        // Its top stops below the host's header when "Show map" scrolls the page back to it.
        'grid scroll-mt-[var(--sy-inline-top,0px)] gap-y-4 @min-sy-cols:gap-x-3',
        // The heading's row hugs it: a map column taller than the content would otherwise share
        // its spare height into that row, opening a gap under the heading.
        hasMap && '@min-sy-cols:grid-rows-[auto_1fr]',
        // The map's track stops where its square does, so the content takes the room it leaves.
        hasMap &&
          (classPage
            ? '@min-sy-cols:grid-cols-[minmax(0,1fr)_minmax(352px,min(40%,var(--sy-map-cap,75vh)))]'
            : '@min-sy-cols:grid-cols-[minmax(352px,1fr)_minmax(0,min(60%,var(--sy-map-cap,75vh)))]'),
        // With the filters on the map, the list gives the map room to hold them: 30% of the
        // widget, between 288px and 400px. The calendar keeps its share for the month's grid.
        sidePanel &&
          topKind !== 'calendar' &&
          '@min-sy-panel:grid-cols-[clamp(288px,30%,400px)_1fr]',
      )}
      // Where the host's header ends, and 16px under it, where everything that sticks stops. The
      // square's cap keeps 16px clear above and below it, the rows' 16px gap under the heading and a
      // framed box's padding; its floor keeps a map on a window too short for all of that.
      style={
        {
          '--sy-inline-top': `${top}px`,
          '--sy-stick-top': `${top + 16}px`,
          '--sy-map-cap': `max(240px, min(75vh, 100vh - ${top + 48 + toolbarHeight + headingHeight}px - var(--sy-box-pad, 0px)))`,
          '--sy-aside-h': `${asideHeight}px`,
        } as CSSProperties
      }
    >
      <div
        ref={setHeadingRow}
        data-sy-heading-row
        className="col-span-full min-w-0"
        style={{ scrollMarginTop: top + 16 }}
      >
        <div ref={setAbove} className="px-gutter empty:hidden" />
        {heading}
      </div>
      {hasMap && (
        <div className="px-gutter @min-sy-cols:col-start-2 @min-sy-cols:row-start-2 @min-sy-cols:ps-0">
          <div
            // The toolbar, the map and what the view puts under it stick together. The square is
            // capped to what fits below the header beside them, so all of it stays in view; the
            // track already is, but for a cap under its 352px floor. With the filters on it, the
            // map keeps its column's width instead and only its height is capped: a narrower
            // square would open a gap beside the list. Stacked, the toolbar follows the map strip
            // instead, next to the list it narrows.
            className={clsx(
              'flex flex-col @min-sy-cols:sticky @min-sy-cols:top-[var(--sy-stick-top,16px)] @min-sy-cols:ms-auto @min-sy-cols:block @min-sy-cols:max-w-[var(--sy-map-cap,75vh)]',
              sidePanel && '@min-sy-panel:max-w-none',
            )}
          >
            {filtering && (
              <div
                ref={setToolbar}
                // Where the side panel shows, it asks the filter questions itself, so the row has
                // nothing left to hold.
                // Its gap to the map is its own padding beside a list, so the height measured for
                // `--sy-map-cap` holds it.
                className={clsx(
                  'order-last mt-3 @min-sy-cols:order-none @min-sy-cols:mt-0 @min-sy-cols:pb-3',
                  sidePanel && '@min-sy-panel:hidden',
                )}
              >
                {/* A view's own control leads it (`InlineTools`: a list's Calendar, the calendar's
                    List), then the filter buttons, on one line where they fit. One gap between
                    every control. */}
                <div className="flex items-start gap-2">
                  <div ref={setTools} className="flex shrink-0 empty:hidden" />
                  {/* In one column the toolbar always takes the one Filters button, even where the
                      row would fit: a phone's toolbar stays one tap target, whatever the answers
                      make the row. */}
                  <FilterMenus fit collapse={!sideBySide} />
                </div>
              </div>
            )}
            <div
              ref={setMapBox}
              // ⚠ `contain: layout` makes this box the containing block for whatever is fixed in the
              // map, whose own layer fills it (`MapLayer inBox`). `transform-gpu` gives WebKit's
              // compositor the same box to clip it to (#424).
              className={clsx(
                // ⚠ `w-full`: with an auto width, the box carries the height cap over to the width
                // and shrinks back into a smaller square, leaving its track half empty. So the aside
                // takes the square's height alone, and what is left of it is a wider rectangle.
                'relative h-[clamp(180px,33vh,320px)] transform-gpu overflow-clip rounded-2xl border border-divider [contain:layout] @min-sy-cols:aspect-square @min-sy-cols:h-auto @min-sy-cols:max-h-[max(240px,calc(var(--sy-map-cap,75vh)_-_var(--sy-aside-h,0px)))] @min-sy-cols:w-full',
                // Mapbox's right-hand corners, the credits and the wordmark, move in beside it.
                sidePanel &&
                  // ⚠ `w-full`: with an auto width, the square carries the height cap over to the
                  // width and the map shrinks back into a smaller square.
                  '@min-sy-panel:max-h-[var(--sy-map-cap,75vh)] @min-sy-panel:w-full',
                sidePanel && !folded && '@min-sy-panel:[--sy-map-end:256px]',
              )}
            >
              {map?.(
                panelShown && folded && (
                  <FilterSideButton ref={takeFocus} onShow={() => fold(false)} />
                ),
              )}
              {map && panelShown && !folded && (
                <SideFilters hideRef={takeFocus} onHide={() => fold(true)} />
              )}
            </div>
            <div ref={setAside} className="flex flex-col gap-4 pt-4 empty:hidden" />
          </div>
        </div>
      )}
      {/* The page heading sets the width here, so the bands' own cap is lifted. */}
      <div
        ref={setColumn}
        // The place search is where a visitor says where, so it stays in view while the list
        // scrolls.
        className="sticky-search flex min-w-0 flex-col pt-2 [--sy-content-max:none] @min-sy-cols:col-start-1 @min-sy-cols:row-start-2 @min-sy-cols:pt-0"
      >
        <InlineAboveProvider value={above}>
          <InlineAsideProvider value={sideBySide ? aside : null}>
            <InlineToolsProvider value={toolbarShown ? tools : null}>
              {children}
            </InlineToolsProvider>
          </InlineAsideProvider>
        </InlineAboveProvider>
        <div ref={setColumnEnd} aria-hidden />
        {mapAway && (
          <ShowMapButton
            sticky
            onClick={() => {
              // The page goes back to the widget's top first, so closing the map lands on the
              // place's heading, with the map strip in view, rather than deep in the list. Not
              // where the map opens in a new tab instead: the page has nothing to come back to.
              if ('expand' in expandMap) grid?.scrollIntoView({ block: 'start' })
              openExpanded(expandMap)
            }}
          />
        )}
      </div>
    </div>
  )
}

/**
 * Whether the grid lays out two columns, read off its computed tracks, so the answer is the
 * container query's own (`@min-sy-cols:`) rather than a second copy of its width.
 */
function useTwoColumns(grid: HTMLElement | null) {
  return useMeasured(grid, twoColumns, false)
}

const twoColumns = (grid: HTMLElement) =>
  getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length > 1

const tooSmallMessage = ({ width, height }: Box) =>
  `this embed has ${width}×${height}px, under the ${MIN_INLINE_WIDTH_PX}px width the atlas needs ` +
  `(and ${MIN_INLINE_HEIGHT_PX}px of height where the page cannot let it grow), so it shows only ` +
  'its heading and "Expand map". Give the element more room to show the classes — see ' +
  '"Sizing the element" in the embedding guide.'

/**
 * The inline box, which `InlineLayout` and the view stories' harness both draw. No padding: the
 * host pads its own content, and the widget's text lines up with the host's. The host's background
 * shows through where it is a gentle step from our own white (or black in dark mode), named for
 * what must cover the rows scrolling under it (`--sy-surface`), with the colour ramps rebuilt on it
 * so the fills still stand off the page; anywhere else, the theme's own, rounded and padded apart
 * from the page.
 */
export function useInlineBox(box: HTMLElement | null) {
  const surface = useHostSurface(box)
  const ramps = useHostRamps(surface)

  return {
    className: clsx(
      // ⚠ `isolate`: the widget's own stacking context, so no z-index inside it — a sticky band, a
      // pressed toggle — can paint over the host page's own sticky header.
      // A host that leaves the element unconstrained gets a box no wider than 1280px, centred.
      '@container isolate mx-auto w-full max-w-7xl text-foreground [--spacing-gutter:0px]',
      surface === undefined && 'rounded-2xl bg-background p-6',
    ),
    // The framed box's padding, which the map's cap leaves room for (`InlineColumns`).
    style: {
      ...ramps,
      '--sy-surface': surface,
      '--sy-box-pad': surface === undefined ? '24px' : undefined,
    } as CSSProperties,
  }
}

/**
 * The widget's own background under the host's header, across the box, once the box has scrolled
 * up under it. A header that fades out on scroll (Wix's "Fades out") would otherwise leave the
 * sticky bands floating below a strip of the list scrolling past; behind a header that shows, it is
 * never seen. It sits just above its own place, so it takes no room, and it stays invisible until
 * it sticks: at rest it would paint over the host's page above the widget.
 * ⚠ Its parent must contain its margin (`flow-root`), or it collapses through and the content
 * measures short of the element, which `useGrowHost` reads as a host that clips.
 */
function HeaderBackdrop({ box, top }: { box: HTMLElement | null; top: number }) {
  const [stuck, setStuck] = useState(false)
  // As tall as what sticks stands below: the header, and the 16px under it.
  const height = top + 16

  useEffect(() => {
    if (!box || !top) return
    const win = box.ownerDocument.defaultView ?? window
    let frame = 0
    const read = () => {
      frame = 0
      try {
        const contentTop =
          box.getBoundingClientRect().top + parseFloat(getComputedStyle(box).paddingTop)

        setStuck(contentTop < height)
      } catch {
        setStuck(false)
      }
    }
    const measure = () => {
      if (!frame) frame = win.requestAnimationFrame(read)
    }

    read()
    win.addEventListener('scroll', measure, { passive: true })
    win.addEventListener('resize', measure)

    return () => {
      win.cancelAnimationFrame(frame)
      win.removeEventListener('scroll', measure)
      win.removeEventListener('resize', measure)
    }
  }, [box, top, height])

  if (!top) return null

  return (
    <div
      aria-hidden
      className={clsx(
        // `z-[2]`: over the rows scrolling under it, level with the sticky bands that follow it.
        'pointer-events-none sticky top-0 z-[2] bg-(--sy-surface,var(--color-background))',
        !stuck && 'invisible',
      )}
      style={{
        height,
        marginTop: -height,
        // Across a framed box's padding too.
        marginInline: 'calc(var(--sy-box-pad, 0px) * -1)',
      }}
    />
  )
}

function InlineLayout() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const { hasMap } = useWidgetMode()
  const { expanded } = useExpansion()
  const host = useMemo(hostElement, [])
  const gutter = useHostGutter(host)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  // Without a host element (the standalone page framed, a component library's story), the header
  // is looked for outside the widget's own box.
  const stickTop = useHeaderOffset(host ?? box, 'stuck')
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  const boxed = useGrowHost(host, content)
  const small = useTooSmall(box, boxed)
  const inlineBox = useInlineBox(box)
  const heading = useRef<HTMLDivElement>(null)
  const lastPath = useRef(pathname)
  // The view the widget opened on, which a host's own `h1` titles (`PlaceHeading`): followed
  // through the replaces that settle it (the home redirect) until the visitor first moves.
  const [initialView, setInitialView] = useState(pathname)
  const moved = useRef(false)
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

  useLayoutEffect(() => {
    if (moved.current || pathname === initialView) return
    if (navigationType === 'REPLACE') setInitialView(pathname)
    else moved.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each path change is read once, with the navigation that made it
  }, [pathname])

  // A new view starts at its own top: opening a city from the bottom of a long list would
  // otherwise leave the visitor looking at the middle of the next page. A view reached in the
  // expanded map is waiting when it closes, so the path is held until then.
  useEffect(() => {
    if (pathname === lastPath.current) return
    if (navigationType !== 'REPLACE') opened.current = true
    if (expanded) return
    lastPath.current = pathname
    if (!opened.current) return
    opened.current = false

    // The whole row: the way back sits above the heading, and must come into view with it.
    const element = heading.current?.closest('[data-sy-heading-row]')

    if (element && element.getBoundingClientRect().top < top) element.scrollIntoView()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a navigation, or closing the map after one, is the only trigger
  }, [pathname, expanded])

  return (
    <>
      {/* Clear of what sits above it in the host's page, its header included: not in a frame,
          which has none, nor where the host holds it in a box of its own. Clear of the window's
          sides where the host gives it no room (`useHostGutter`). Outside the box, so its
          container queries keep measuring the box. */}
      <div
        className={boxed ? 'h-full' : host ? 'pt-6' : undefined}
        style={{ paddingInline: gutter }}
      >
        <div
          ref={setBox}
          className={clsx(inlineBox.className, boxed && 'h-full overflow-y-auto')}
          style={inlineBox.style}
        >
          {small ? (
            // Too small to browse in: the place, and the way to an atlas that fits.
            <div ref={setContent} className="flex flex-col items-start gap-3">
              <PlaceHeading initialView={initialView} />
              <ExpandButton />
            </div>
          ) : (
            // `flow-root`: the backdrop's negative margin stays inside, rather than collapsing
            // through and shrinking the content `useGrowHost` measures against the element.
            <div ref={setContent} className="flow-root" style={{ minHeight: pinnedHeight }}>
              {!expanded && <HeaderBackdrop box={box} top={top} />}
              <MapProviders inline>
                <InlineColumns
                  heading={
                    // `tabIndex={-1}`: the expanded map's fallback focus target on close.
                    <div ref={heading} className="px-gutter outline-none" tabIndex={-1}>
                      <PlaceHeading initialView={initialView} />
                    </div>
                  }
                  // The expanded dialog runs its own map, and two maps would fight over the one
                  // camera-settled flag; this one comes back, and re-frames, on collapse.
                  map={expanded ? null : (corner) => <InlineMap controls={corner} />}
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
      </div>
      {hasMap && (
        <ExpandedDialog fallbackFocus={() => heading.current}>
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
