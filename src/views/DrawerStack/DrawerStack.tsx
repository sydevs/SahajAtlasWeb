import type { Geojson, RegionNode } from '@/types'

import {
  type ReactNode,
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'framer-motion'
import clsx from 'clsx'
import { X } from 'lucide-react'

import { geojsonQuery, regionsQuery } from '@/config/api'
import { useActorSelector } from '@/hooks/use-actor-selector'
import { useExpansion } from '@/hooks/use-expansion'
import { useLocale } from '@/hooks/use-locale'
import { Button } from '@/components/atoms/Button'
import { Drawer, DrawerContent, DrawerSlotsProvider } from '@/components/atoms/Drawer'
import { ResetErrorBoundary } from '@/components/molecules'
import { ClientGate } from '@/config/client-gate'
import {
  MIN_MAP_STRIP_PX,
  SHEET_OPEN_PX,
  SHEET_PEEK_PX,
  WidgetWidthContext,
  capStop,
  shortSheetCap,
  useIsShortViewport,
  useIsWide,
} from '@/config/responsive'
import { useBrowsedCountry, useMapCorner, useSheetCover } from '@/config/store'
import { frameElement, overlayContainer } from '@/lib/overlay'
import {
  type StackEntry,
  backStep,
  baseStackEntry,
  isCalendarFullWidth,
  isFilterOverlay,
  isOnline,
  isSubmitOverlay,
  type SubmitEntry,
  isoCountryCode,
  passablePlaces,
  placePathsOf,
  resolveStack,
  submitTitleKey,
} from '@/lib/shape'
import { NO_BUTTONS } from '@/hooks/use-filter-buttons'
import { SHOW_MAP_CLEARANCE, ShowMapButton, useFocusOnHide } from '@/views/ShowMapButton'
import { wakesSheetLoop } from '@/views/DrawerStack/sheet-wake'
import { submitSheetChrome } from '@/views/DrawerStack/submit-panel'
import { ViewLayer } from '@/views/DrawerStack/ViewLayer'
import {
  capPoints,
  FIT_SNAP,
  heldFoldPx,
  HOME_SNAP,
  OPEN_SNAP,
  resolveStop,
  sheetLadder,
  sheetOpening,
  type Stop,
} from '@/views/DrawerStack/sheet-ladder'
import { useFitSnap } from '@/views/DrawerStack/use-fit-snap'
import { createSheetStore } from '@/views/DrawerStack/sheet-machine'
import { DrawerControlContext, NO_DRAWER_CONTROL } from '@/views/shared'
import { DrawerErrorFallback, DrawerLoading } from '@/views/fallbacks'
import { CountriesView } from '@/views/CountriesView/CountriesView'
import { SearchView } from '@/views/SearchView/SearchView'
import { FilterView } from '@/views/FilterView/FilterView'
import { RegionView } from '@/views/RegionView/RegionView'
import { OnlineView } from '@/views/OnlineView/OnlineView'
import { EventView } from '@/views/EventView/EventView'

// The two views most visitors never open, split out of the eager graph (issue #96). Each
// one is the only consumer of a large dependency the widget would otherwise pay for at first
// paint on every host page. The calendar owns its own Month and Week. Registration owns
// react-hook-form plus the resolver.
//
// These are the RIGHT two to split, because neither can be the first thing on screen
// by accident. Each is reached by pressing something — the calendar button, an event's
// Register action — or by a deep link that is already a deliberate act. The views
// that CAN be the entry point — the country index, a region, search, an event — stay eager,
// so the common path still resolves inside the graph the host already fetched.
//
// These are minted per attempt, not once at module scope, for the reason spelled out in
// `EventView.tsx`. React caches a lazy component's REJECTED payload forever. A module-scope
// `lazy` would leave the drawer boundary's "Try again" re-throwing the stored rejection
// instantly — the visibly-does-nothing button that issue #89 removed. The two are minted
// together, because one reset serves one boundary. A fresh `lazy` for a view that did not
// fail costs nothing, since the object stays inert until rendered, and only one of them is
// ever mounted at a time.
const loadSecondaryViews = () => ({
  CalendarView: lazy(() =>
    import('@/views/CalendarView/CalendarView').then((m) => ({ default: m.CalendarView })),
  ),
  RegistrationView: lazy(() =>
    import('@/views/RegistrationView/RegistrationView').then((m) => ({
      default: m.RegistrationView,
    })),
  ),
  // The add-a-class and correction flows (#147): a panel of its own over a sheet, the inline
  // column's view without one.
  SubmitView: lazy(() =>
    import('@/views/SubmitView/SubmitView').then((m) => ({ default: m.SubmitView })),
  ),
})

type SecondaryViews = ReturnType<typeof loadSecondaryViews>

// Frames a stationary sheet holds before the `--sy-sheet-top` mirror parks itself (about
// 0.5s at 60fps — well past the end of any vaul spring). See the effect below for why it
// parks at all.
const IDLE_FRAMES = 30

type Direction = 'left' | 'bottom'

// Dispatches the active (top) view's inner content. Only the top view renders, so each view
// frames the map for its own level on mount.
//
// The lazy views arrive as a prop, rather than being read from module scope, so
// the identity a boundary reset replaces is the one this renders — see `loadSecondaryViews`.
function TopView({ entry, secondary }: { entry: StackEntry | null; secondary: SecondaryViews }) {
  if (!entry) return <CountriesView />

  switch (entry.kind) {
    case 'search':
      return <SearchView />
    case 'calendar':
      return <secondary.CalendarView view={entry.view} />
    case 'filters':
      return <FilterView />
    case 'region':
      return <RegionView slug={entry.slug} />
    case 'online':
      return <OnlineView path={entry.path} regionSlug={entry.regionSlug} />
    case 'event':
      return <EventView basePath={entry.path} id={entry.id} />
    case 'register':
      return <secondary.RegistrationView eventPath={entry.eventPath} />
    case 'add':
    case 'correct':
      return <secondary.SubmitView entry={entry} />
  }
}

/**
 * The expanded map's way back to the page: floating at the bottom middle of the map, which on a
 * bottom sheet means just above the sheet's live top edge (`--sy-sheet-top`, mirrored onto the
 * wrapper it renders in).
 */
function CloseMapButton({ beside }: { beside: boolean }) {
  const { t } = useLocale()
  const { collapse } = useExpansion()

  return (
    <Button
      className={clsx(
        'fixed z-[45] -translate-x-1/2 rtl:translate-x-1/2',
        // Beside a left panel, the middle of the MAP is the middle of what the panel leaves.
        beside
          ? 'start-[calc(50%+var(--sy-drawer-w,384px)/2)] bottom-6'
          : 'start-1/2 top-[max(12px,calc(var(--sy-sheet-top,var(--sy-frame-h))-56px))]',
      )}
      radius="full"
      size="sm"
      variant="floating"
      onClick={collapse}
    >
      <X size={16} />
      {t('common.map.close')}
    </Button>
  )
}

// The whole drawer navigation, derived purely from the pathname. ONE persistent vaul
// drawer holds the active (top) view. The sheet renders once — DrawerStack owns the
// DrawerContent, and views are just its inner content. So navigating never remounts or
// re-slides the drawer. The inner content cross-fades instead. Every view is handled the same
// way: Back goes where it says (`backStep`), and the one view with no parent
// (CountriesView) collapses to its peek instead. Nothing draws the history behind the view:
// Back names it. Direction is left at ≥md, bottom on mobile.
//
// `inline` is the inline embed's content column: the same stack and the same views, in the
// page's own flow, with no drawer and no sheet. Its map, where it has one, sits beside it rather
// than under it.
//
// `view` stands in for the routed view while the route is its `path`: a story previewing one view
// with its own props, in the real sheet. Anywhere else the stack routes as usual.
export function DrawerStack({
  inline = false,
  view,
}: { inline?: boolean; view?: { path: string; node: ReactNode } } = {}) {
  const location = useLocation()
  // Reads off the location rather than through `useSearchParams`, which would add a
  // second subscription for a value this component already re-renders on.
  const searchCenter = new URLSearchParams(location.search).get('center')
  const navigate = useNavigate()
  // `t` comes off `useLocale`, not a second `useTranslation` call: the hook already
  // holds one for the default (`common`) namespace, and hands it back for exactly this
  // reason. A second call would double this component's i18next subscription, and
  // DrawerStack re-renders on every navigation.
  const { t } = useLocale()
  // Read unconditionally, like every other seam consumer: with no surface above this
  // component, it is the no-op provider, and the Escape ladder below simply ends where
  // it always did.
  const { expanded, collapse } = useExpansion()
  // A sheet over a map: every snap, peek and camera-cover behaviour below needs one. Only the
  // inline column has none — a map-less atlas is always inline (`App`).
  const sheeted = !inline
  const queryClient = useQueryClient()
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  // How wide the WIDGET is, not the screen (issue #107). `container` is the inline content
  // column. In map mode there is no such element, but there can be a FRAME — the expanded
  // dialog. Where one exists, it is the honest answer to "does a 384px side panel leave usable
  // space beside it?", because the panel sits inside it. With no frame, this call is
  // `useIsWide(null)`, the viewport. On a map the map controller measures that frame and provides
  // the answer to the map and to this stack alike (`MapboxControllerProvider`), so the map's
  // controls cannot disagree with the panel; inline, this stack measures its own column and
  // provides it at its foot. Either way no descendant can
  // disagree with the drawer it sits in.
  const provided = useContext(WidgetWidthContext)
  const measured = useIsWide(provided === null ? (container ?? frameElement()) : null)
  const isWide = provided ?? measured
  const direction: Direction = isWide ? 'left' : 'bottom'
  // The phone sheet's stop, and the intents a dismissal leaves for the next location
  // (`sheet-machine.ts`). Its landing rewrite navigates through the latest `navigate`.
  const navigateRef = useRef(navigate)

  useLayoutEffect(() => {
    navigateRef.current = navigate
  })
  // ⚠ The rewrite reads `navigateRef.current`, never `navigate`: this callback outlives every
  // render, and closing over one would pin that render's whole scope for the sheet's lifetime.
  const [sheetStore] = useState(() =>
    createSheetStore((to, state) => navigateRef.current(to, { replace: true, state })),
  )
  const snap = useActorSelector(sheetStore, (sheet) => sheet.context.snap, OPEN_SNAP)
  // Whether the sheet is sitting at its peek, measured by the sheet-top loop below. Never true
  // where the sheet cannot collapse, since the loop does not run there.
  const [atPeek, setAtPeek] = useState(false)
  // Whether the sheet leaves less than `MIN_MAP_STRIP_PX` of map above it, from the same loop.
  const [sheetTall, setSheetTall] = useState(false)
  const sheetOriginRef = useRef<HTMLDivElement>(null)
  // The wrapper "Close map" renders in, which reads the sheet's live top off this mirror.
  const floatRef = useRef<HTMLDivElement>(null)
  // The lazy components ARE the retry state — the boundary's reset swaps in fresh ones.
  // Same shape, and the same reasoning, as EventView's `EventDetails`.
  const [secondary, setSecondary] = useState(loadSecondaryViews)

  const entries = useMemo(() => resolveStack(location.pathname), [location.pathname])
  // Filters over the full-width calendar (map mode) render as a separate modal drawer
  // OVER the still-mounted calendar — from the right at ≥md, a bottom sheet on mobile —
  // rather than replacing it. So the calendar stays the base view, and the trailing
  // `filters` entry peels off into the overlay below. (Inline keeps the plain replace-stack
  // behaviour: an overlay belongs to a sheet over a map.)
  const filterOverlay = isFilterOverlay(entries, sheeted)

  // Reads through `baseStackEntry` rather than the last non-overlay entry — the same value
  // either way, but stated in the shared vocabulary, so `top.path` is provably
  // `topViewKey(location.pathname, hasMap)`. `useFrameOnTop` compares itself against
  // that key to tell whether it is still the view on top, and the two agreeing is what
  // makes the comparison mean anything. Inline, they part only on a filters, add or correct
  // route, and none of those views frames the map through `useFrameOnTop`.
  const top = baseStackEntry(entries, sheeted) ?? null
  // The calendar's Month is the one full-width view: it fills the widget, minus the floating
  // margins, instead of the 384px left panel (the Drawer `wide` variant). Its Week is one column
  // and keeps the panel, so the map stays in view. `isWide` is here because the wide panel exists
  // only above the crossing (#331).
  const wide = isCalendarFullWidth(top, isWide)
  // What Back does, worked out once for its label and its press. A fresh deep link's climb follows
  // the region tree, not the words typed: `/united-kingdom/south-east/london` shows London, and
  // Back must lead to the UK at `/gb`, not a `/united-kingdom` that doesn't exist. It also passes
  // over venues and one-class places. The caches are read, never observed: this component stays
  // mounted all session, and an observer would keep the wholesale caches from ever being
  // collected. `cachesFilled` re-reads them when either arrives, since a deep link renders this
  // before they do.
  const cachesFilled = useSyncExternalStore(
    useCallback(
      (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
      [queryClient],
    ),
    () =>
      `${queryClient.getQueryState(regionsQuery().queryKey)?.dataUpdatedAt}:${
        queryClient.getQueryState(geojsonQuery().queryKey)?.dataUpdatedAt
      }`,
  )
  // The places a climb passes over walk every class in the feed, and the place paths build a Map
  // of the whole region tree, so both are worked out per feed rather than per navigation.
  const climb = useMemo(() => {
    const regions = queryClient.getQueryData<RegionNode[]>(regionsQuery().queryKey)
    const feed = queryClient.getQueryData<Geojson>(geojsonQuery().queryKey)

    return {
      pathOf: placePathsOf(regions),
      passable:
        regions && feed
          ? passablePlaces(
              regions,
              feed.features.map(({ properties }) => ({
                region: properties.region,
                online: isOnline(properties),
              })),
            )
          : undefined,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cachesFilled` is the re-read trigger for caches nothing here observes
  }, [queryClient, cachesFilled])
  const step = useMemo(() => backStep(location, climb), [location, climb])
  // The country on screen, kept through the routes that name none (search, calendar), so the
  // place search a country page opens stays in that country. The world view clears it.
  const setBrowsedCountry = useBrowsedCountry((s) => s.setCode)

  useEffect(() => {
    const first = location.pathname.split('/')[1]
    const code = isoCountryCode(first)

    if (!first || code) setBrowsedCountry(code)
  }, [location.pathname, setBrowsedCountry])

  const canCollapse = sheeted && direction === 'bottom'

  // How tall the top view opens on a phone (`sheetOpening` says why each one does).
  const opening = sheetOpening(top?.kind)
  const classView = top?.kind === 'event'
  const fitsContent = opening === 'fit'
  // Keys the open stop per class, so class B tapped after class A opens at B's own fit.
  const openedClass = classView ? location.pathname : null
  const { fit, fold: measuredFold } = useFitSnap(canCollapse && fitsContent, location.pathname)
  const fold = classView ? (heldFoldPx(snap) ?? measuredFold) : null
  const home = opening === 'home'
  const ladder = useMemo(
    () => sheetLadder({ classView, fit, fold, home }),
    [classView, fit, fold, home],
  )
  const { points: snapPoints } = ladder
  const openSnap = fitsContent ? FIT_SNAP : home ? HOME_SNAP : OPEN_SNAP
  const vaulSnap = resolveStop(ladder, snap)
  // A short window caps the pixel stops (`shortSheetCap`) only on the way to vaul, so
  // `snap` keeps naming the logical stop and everything that compares it stays as it is. The
  // near-full stop is a fraction, and still covers the map on purpose.
  const shortViewport = useIsShortViewport()
  const snapCap = shortViewport && canCollapse && !frameElement() ? shortSheetCap() : null
  // Memoised like the ladder it is built from: vaul re-measures every stop when this changes.
  const shownSnapPoints = useMemo(() => capPoints(snapPoints, snapCap), [snapPoints, snapCap])
  const shownSnap = capStop(vaulSnap, snapCap)
  // vaul echoes every stop it is handed back through this setter (`onVaulSnap` says what one means).
  const setShownSnap = (next: Stop) =>
    sheetStore.send({ type: 'VAUL_SNAP', next, ladder, cap: snapCap, openSnap })
  // What the sheet covers of the map, resolved from the snap it sits at, so the camera reserves
  // the collapsed peek while the sheet is collapsed and a class's taller sheet while it is open.
  // The near-full stop hides the class's pin whatever the camera does, so there the camera frames
  // for the key-facts stop, or the shared open stop.
  const coverPx = typeof vaulSnap === 'string' ? parseFloat(vaulSnap) : (fold ?? SHEET_OPEN_PX)
  const sheetCover = !canCollapse ? null : Math.min(coverPx, snapCap ?? Infinity)
  const setSheetCover = useSheetCover((s) => s.setBottom)

  useEffect(() => {
    setSheetCover(sheetCover)

    return () => setSheetCover(null)
  }, [sheetCover, setSheetCover])

  // The sheet's near-full stop covers the map's corner all but its top edge, which would show as
  // a row of slivers above the sheet. Everywhere else a drawer either leaves the corner clear or
  // covers it whole. The inline column is no sheet, so it never hides the inline map's.
  // Any sheet that tall cuts through the corner, so it goes; the filters, a form over the page,
  // also dim what is left of the map above them.
  const dimmed = canCollapse && sheetTall && top?.kind === 'filters'
  const cornerHidden = canCollapse && sheetTall
  // On a list the sheet covers, "Show map" lowers it to its peek. Not on a class, its sign-up,
  // the filters or the add-a-class flow, whose own footers hold the bottom of the screen.
  const showMap = cornerHidden && !NO_BUTTONS.has(top?.kind ?? '')
  const setCornerHidden = useMapCorner((s) => s.setHidden)
  // A keyboard press of "Show map" lands on "Close map" once the sheet is down, or on the sheet.
  const armShowMapFocus = useFocusOnHide(
    showMap,
    () =>
      floatRef.current?.querySelector<HTMLElement>('button') ??
      overlayContainer()?.querySelector<HTMLElement>('[data-vaul-drawer]'),
  )

  useEffect(() => {
    setCornerHidden(cornerHidden)

    return () => setCornerHidden(false)
  }, [cornerHidden, setCornerHidden])

  // Mirrors the active sheet's live top onto the sheet itself, every frame, so what reads it
  // tracks a drag without waiting for the snap to settle (map plus mobile only). It is what
  // pins EventView's sticky register bar to the viewport edge — inside the transformed sheet,
  // `position: fixed` resolves against the sheet, so the bar offsets by the live top instead
  // (issue #52, WS4) — and what tells ViewLayer the sheet is at its peek.
  //
  // CSS anchor positioning cannot retire this loop, so no `build.target` raise does
  // either. `anchor()` is valid only in inset properties, and `Fallbacks`'
  // `CENTERED_BODY` reads this variable in `max-height`, so that consumer keeps the
  // loop running however high the floor goes.
  useEffect(() => {
    // This effect runs for every bottom-sheet view, root included. The sticky register bar only
    // exists above the root, but `--sy-sheet-top` has other consumers.
    // The error and loading bodies centre themselves within the VISIBLE sheet, and the root
    // can fail too, on a cold `['countries']` read. Without the variable there, they would
    // centre inside a body that is `h-dvh` tall while only its top 356px is on screen — below
    // the fold, which is the same bug that made both states invisible on mobile in the first
    // place (issue #89).
    if (!canCollapse) return
    let raf = 0
    let still = 0
    let last = Number.NaN
    // This looks the sheet up lazily — it mounts with this effect — and caches it, so there
    // is no need to re-query the DOM every frame. `isConnected` is what makes caching safe
    // now that the effect no longer re-runs per depth change. Two elements carry
    // `[data-vaul-drawer]`, the main sheet and the filter overlay, so a resize across the md
    // breakpoint can leave this holding the overlay. Once that overlay closes, a detached
    // node measures `top: 0`, and the live sheet would stop being tracked.
    //
    // ⚠ **Scoped to this widget's own portal target, not `document`.** Both drawers portal
    // through `overlayContainer()` — the frame, or the theme root — never `document.body`,
    // whatever an older comment here claimed. A document-wide query reaches the HOST's DOM,
    // and vaul is a common shadcn dependency. A drawer of theirs, earlier in document order,
    // would win. This code would then write an inline `--sy-sheet-top` onto a host node
    // every frame.
    let sheet: HTMLElement | null = null
    const tick = () => {
      if (!sheet?.isConnected) {
        sheet = (overlayContainer() ?? document).querySelector<HTMLElement>('[data-vaul-drawer]')
      }
      // No sheet still counts as a settled frame: counting it as movement would
      // re-arm the loop (and re-run the query) every frame forever, which is exactly
      // the cost this parks to avoid.
      if (!sheet) {
        still += 1
      } else {
        // This measures against the box the fixed layer resolves against, not the
        // viewport. `getBoundingClientRect().top` is a VIEWPORT coordinate. It is
        // consumed as `bottom:` on the sticky Register bar, which a frame contains
        // (`contain: layout`). Left raw, it sat out inside the expanded dialog by exactly the
        // dialog's offset from the window's top. With no frame, the offset is zero.
        // This reads from the node the overlay module already tracks, NOT
        // `document.querySelector('[data-sy-frame]')`. That would search the host's
        // whole document, so an element of theirs carrying the attribute would win on
        // document order and offset the bar by its box. Its RECT is still read per
        // frame — the dialog's top follows the host's header — but the lookup itself is a
        // module read, not a query.
        // ⚠ This is guarded, like every host-DOM read in this app. Hosts
        // patch `getBoundingClientRect` — consent wrappers, anti-fingerprinting
        // extensions. A THROW here would kill the loop permanently, because the `raf =`
        // reassignment below would never run, and then it would re-throw into the
        // host's `window.onerror` on every wake event. A `NaN` is worse than it looks.
        // `top === last` is never true, so `still` resets every frame and the loop
        // never parks, spending a forced layout flush per frame on somebody else's
        // page.
        let top = Number.NaN
        let box = 0

        try {
          // ⚠ Read against a `fixed` origin on the same layer, not against the viewport. While
          // the iOS keyboard is up, Safari pans the page, and a rect read alone shifts by that
          // pan. The loop then parks on the panned value, because the pan ending fires nothing
          // that wakes it, and the Register bar stays stranded mid-screen. Both rects shift
          // together, so the difference holds through a pan, and the origin lands on a frame's
          // edge where one contains the layer.
          const origin =
            sheetOriginRef.current?.getBoundingClientRect().top ??
            frameElement()?.getBoundingClientRect().top ??
            0

          top = sheet.getBoundingClientRect().top - origin
          // Read with the rects, before the writes below dirty the style.
          box = frameElement()?.clientHeight ?? window.innerHeight
        } catch {
          top = Number.NaN
        }

        if (!Number.isFinite(top)) {
          still += 1
        } else if (top === last) {
          still += 1
        } else {
          still = 0
          last = top
          sheet.style.setProperty('--sy-sheet-top', `${top}px`)
          floatRef.current?.style.setProperty('--sy-sheet-top', `${top}px`)
          // One answer for the peek, from the live top rather than from the settled snap, so a
          // sheet dragged up fills in as it rises instead of when it lands. ViewLayer hides what
          // the peek cannot show off the attribute; the header's controls read `collapsed`, which
          // is this same boolean — decided twice, they disagreed for the length of a drag and the
          // row offered a view's actions over an invisible body. The state setter bails out on an
          // unchanged value, so this re-renders once per crossing, not once per frame.
          const atPeekNow = box - top < SHEET_PEEK_PX + 8

          sheet.toggleAttribute('data-sy-peek', atPeekNow)
          setAtPeek(atPeekNow)
          setSheetTall(top < MIN_MAP_STRIP_PX)
        }
      }

      // Parks once the sheet has held still, and lets the events that can move it
      // wake the loop back up. Reading `getBoundingClientRect` forces a style/layout
      // flush, so an always-on loop would spend the map's frame budget on exactly the
      // most constrained devices — and the sheet stays stationary for almost all of a
      // session. Half a second of stillness is well past the end of any vaul spring.
      raf = still > IDLE_FRAMES ? 0 : requestAnimationFrame(tick)
    }

    // Only this widget's OWN events wake it. These listen on the host page's document,
    // because `resize` and a composed pointer event both arrive there. So an unfiltered
    // handler would restart the loop on any click anywhere on the embedding page, and on
    // any CSS transition it runs — which on a transition-heavy host would mean the loop
    // never parks at all. That would spend a third party's main-thread budget to solve a
    // problem that belongs to this widget alone. `wakesSheetLoop` owns that filter, and
    // why it reads the composed path rather than the target.
    const wake = (event?: Event) => {
      if (!wakesSheetLoop(event, sheet)) return

      still = 0
      raf ||= requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    // The three ways the top edge moves: a drag (no transition — vaul writes the
    // transform per pointer event), a snap animation, and a viewport resize.
    document.addEventListener('pointerdown', wake, true)
    window.addEventListener('resize', wake)
    document.addEventListener('transitionrun', wake, true)

    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', wake, true)
      window.removeEventListener('resize', wake)
      document.removeEventListener('transitionrun', wake, true)
    }
  }, [canCollapse])

  // Each view opens at its own height (`sheetOpening`), keyed on the view KIND (not `wide`).
  const viewKey = `${top?.kind}:${openedClass ?? ''}`

  useEffect(() => {
    if (direction === 'bottom')
      sheetStore.send({ type: 'VIEW_CHANGED', view: viewKey, opening, openSnap })
  }, [direction, opening, openSnap, viewKey, sheetStore])

  // A move that changed no view drops a "Show N classes" intent (`sheet-machine.ts`).
  useEffect(() => {
    sheetStore.send({ type: 'LOCATION_SETTLED', view: viewKey })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per committed location: `viewKey` is read, not watched
  }, [location.key, sheetStore])

  useEffect(() => {
    if (direction === 'bottom') sheetStore.send({ type: 'SEARCH_MOVED' })
  }, [direction, searchCenter, sheetStore])

  // Back, swipe and Esc all run `dismiss`, and Back's label reads the same `step`, so what it
  // says is where it goes. With in-widget history it goes chronologically back, restoring the
  // prior camera. Otherwise it climbs: `navigate(-1)` there would take the HOST page back (the
  // embedded widget shares browser history). The root view collapses to its peek. Closing the
  // filters replaces their own entry instead, or steps back onto the view they covered.
  const dismiss = useCallback(() => {
    if (!step) return sheetStore.send({ type: 'COLLAPSE' })
    // A transition: unmounting a heavy view (the calendar's large grid) would otherwise
    // reconcile synchronously and freeze the click for a beat ("nothing happened").
    startTransition(() => {
      if (step.how === 'history') {
        sheetStore.send({ type: 'STEP_BACK', key: location.key, to: step.to })
        navigate(-1)
      } else if (step.how === 'replace') navigate(step.to, { replace: true, state: location.state })
      // A climb says where it climbed from, so a place that opens its lone class climbs on
      // rather than bouncing back into it (RegionView, `loneClassExit`).
      else navigate(step.to, { state: { climbedFrom: location.pathname } })
    })
  }, [step, navigate, location.key, location.pathname, location.state, sheetStore])

  // Layout phase, so a landed step back's rewrite replaces the entry before it paints.
  useLayoutEffect(() => {
    const { key, pathname, search, state } = location

    sheetStore.send({ type: 'LOCATION', key, pathname, search, state })
  }, [location, sheetStore])

  // "Show N classes" closes the filters like the X does, then opens the results tall.
  const showResults = useCallback(() => {
    sheetStore.send({ type: 'SHOW_RESULTS', tall: canCollapse })
    dismiss()
  }, [canCollapse, dismiss, sheetStore])

  // ⚠ Geometry, not the logical stop: `atPeek` comes from the sheet's live top (the loop above),
  // so a sheet dragged up fills in as it rises, not when it lands. Decided twice, the header and
  // the body disagreed for the length of a drag, and the row offered a view's actions over an
  // invisible body. One local, read by the header's control and by the Escape ladder below, is
  // what keeps them from drifting apart again. The camera is the one reader that stays on the
  // logical stop (`sheetCover`): it frames for where the sheet settles, and following a drag
  // would re-frame the map every frame.
  const collapsed = canCollapse && atPeek
  const control = useMemo(
    () => ({
      // The filter overlay's X is the way out while it covers the calendar.
      backTo: filterOverlay ? undefined : step?.to,
      collapsed,
      toggle: () => sheetStore.send({ type: 'TOGGLE', openSnap }),
      dismiss,
      showResults,
    }),
    [filterOverlay, step, collapsed, openSnap, dismiss, showResults, sheetStore],
  )

  // The filter overlay's own control: its X, swipe and Esc close it the same way, through the
  // same `step`.
  const overlayControl = useMemo(
    () => ({ ...NO_DRAWER_CONTROL, overlay: true, dismiss, showResults: dismiss }),
    [dismiss],
  )

  // Suspense sits OUTSIDE the boundary, so a lazy view's chunk load is a suspend that shows
  // `DrawerLoading` — the shared chrome (header plus Back, rebuilt from the URL) over placeholders
  // shaped like the view — and only a FAILED load throws inward to the boundary. That is what keeps
  // a first open of the calendar, register, or share drawer from flashing blank or unstyled: the
  // drawer's identity is on screen from the first frame, and only its body arrives late (#96).
  const topView = (
    <Suspense fallback={<DrawerLoading />}>
      <ResetErrorBoundary
        FallbackComponent={DrawerErrorFallback}
        onReset={() => setSecondary(loadSecondaryViews())}
      >
        <ClientGate />
        {view && location.pathname === view.path ? (
          view.node
        ) : (
          <TopView entry={top} secondary={secondary} />
        )}
      </ResetErrorBoundary>
    </Suspense>
  )
  const sheet = (
    <DrawerContent
      aria-label={t('countries.title')}
      className={showMap ? SHOW_MAP_CLEARANCE : undefined}
      /**
       * Escape inside the inline embed's expanded map is "Close map", whatever the stack holds
       * (owner, 2026-12-01): the map was opened over the page, and the key puts it away, as it
       * would any dialog. Back stays the visible button's.
       *
       * Built here because it can be nowhere else. A drawer is always the TOPMOST dismissable
       * layer — vaul is a Radix dialog underneath — and Radix delivers Escape to the topmost layer
       * alone, so the expanded dialog around it never sees the key. A menu or modal open above the
       * drawer still takes it first.
       *
       * Elsewhere the ladder runs innermost-first: the stack dismisses while it has somewhere to
       * go, and the sheet collapses to its peek while it can. If the host has hidden or confined
       * "Close map", Escape is still a way out (issue #161).
       */
      onEscapeKeyDown={(event) => {
        if (!expanded && (step || (canCollapse && !collapsed))) return

        event.preventDefault()
        collapse()
      }}
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1">
        {/* `initial={false}`: the first view takes over from the loading shapes already on
            screen, so it arrives without fading in from nothing. Later views still cross-fade. */}
        <AnimatePresence initial={false}>
          <ViewLayer key={top?.path ?? '/'}>{topView}</ViewLayer>
        </AnimatePresence>
      </div>
    </DrawerContent>
  )

  // The filter overlay drawer (map mode only): a modal panel over the mounted
  // calendar — right at ≥md, a bottom sheet on mobile — with its own control.
  // Closing it, by its button, the X or Esc, lands back on /calendar.
  const filterDrawer = filterOverlay ? (
    <DrawerControlContext.Provider value={overlayControl}>
      <Drawer
        key="filter-overlay"
        dismissible
        modal
        open
        direction={isWide ? 'right' : 'bottom'}
        handleOnly={isWide}
        onOpenChange={(o) => !o && overlayControl.dismiss()}
      >
        <DrawerContent aria-label={t('filters.chrome.title')}>
          {/* The one drawer in the app with no fence of its own — a throw here used to
              escape to the app-level boundary and blank the whole widget on the host
              page. This stays safe today only because FilterView reads exclusively
              through non-suspense `useQuery`. Nothing structural keeps it that way
              (issue #89). */}
          <Suspense fallback={<DrawerLoading />}>
            <ResetErrorBoundary FallbackComponent={DrawerErrorFallback}>
              <FilterView />
            </ResetErrorBoundary>
          </Suspense>
        </DrawerContent>
      </Drawer>
    </DrawerControlContext.Provider>
  ) : null

  // The add-a-class panel (#147), over the page it was opened on, which the base sheet keeps.
  // NON-modal, unlike the filter overlay: the page and the map stay live beside it. Not
  // dismissible by drag, because the flow closes from its X and Escape, both the stack's
  // dismiss — so the draft survives, as a Back would leave it.
  const sheetChrome = submitSheetChrome(isWide)
  const submitEntry = isSubmitOverlay(entries, sheeted) ? (entries.at(-1) as SubmitEntry) : null
  const submitPanel = submitEntry ? (
    <DrawerControlContext.Provider value={control}>
      <Drawer
        key={`submit-panel-${direction}`}
        handleOnly
        open
        container={overlayContainer()}
        direction={sheetChrome.direction}
        dismissible={false}
        measureAgainst={frameElement()}
      >
        <DrawerContent
          aria-label={t(submitTitleKey(submitEntry.kind))}
          className={sheetChrome.className}
          handle={false}
          onEscapeKeyDown={(event) => {
            // An open address list, or its not-found line, takes the first Escape: it closes
            // itself. Read off the composed path, since the shadow root retargets the event to
            // the host.
            const origin = event.composedPath()[0]

            if (
              origin instanceof Element &&
              (origin.getAttribute('aria-expanded') === 'true' ||
                origin.closest('[data-sy-search-open]'))
            ) {
              return event.preventDefault()
            }
            control.dismiss()
          }}
        >
          <Suspense fallback={<DrawerLoading />}>
            <ResetErrorBoundary
              FallbackComponent={DrawerErrorFallback}
              onReset={() => setSecondary(loadSecondaryViews())}
            >
              <secondary.SubmitView entry={submitEntry} />
            </ResetErrorBoundary>
          </Suspense>
        </DrawerContent>
      </Drawer>
    </DrawerControlContext.Provider>
  ) : null

  // Inline: the top view in the page's own flow. No cross-fade — two layers would have to
  // overlap, and in flow they would stack instead. Both boxes grow to the content column's full
  // height, beside a taller map too, so a sticky band (`sticky-search`) rides the whole column
  // rather than only its own content's height.
  if (inline) {
    return (
      <WidgetWidthContext.Provider value={isWide}>
        <DrawerControlContext.Provider value={control}>
          <div ref={setContainer} className="flex flex-1 flex-col">
            <DrawerSlotsProvider mode="inline">
              <div key={top?.path ?? '/'} className="flex flex-1 flex-col">
                {topView}
              </div>
            </DrawerSlotsProvider>
          </div>
        </DrawerControlContext.Provider>
      </WidgetWidthContext.Provider>
    )
  }

  // Map mode: the single drawer, plus the sheet's measuring origin, portaled beside it.
  const target = overlayContainer()

  return (
    <DrawerControlContext.Provider value={control}>
      {target &&
        createPortal(
          <>
            <div
              ref={sheetOriginRef}
              aria-hidden
              className="pointer-events-none fixed top-0 h-0 w-0"
            />
            {dimmed && <div aria-hidden className="fixed inset-0 z-30 bg-black/50" />}
            {expanded && (
              // A sheet standing tall over the map hides "Close map" with the map's own corner:
              // there is no map left on screen for it to close, and "Show map" takes the bottom.
              <div ref={floatRef} className={cornerHidden ? 'hidden' : 'contents'}>
                <CloseMapButton beside={isWide && !wide} />
              </div>
            )}
            {showMap && (
              <ShowMapButton
                onClick={(event) => {
                  armShowMapFocus(event.currentTarget)
                  // The list starts again at its top, so the sheet lowers onto what heads it.
                  target
                    ?.querySelector('[data-vaul-drawer]')
                    ?.querySelectorAll<HTMLElement>('[data-band="body"]')
                    .forEach((body) => body.scrollTo({ top: 0 }))
                  // To the peek, whatever stop the machine last recorded: the button shows off the
                  // sheet's live height, which a drag can move before the snap settles.
                  sheetStore.send({ type: 'COLLAPSE' })
                }}
              />
            )}
          </>,
          target,
        )}
      <Drawer
        key={direction}
        dismissible
        enterInPlace
        open
        activeSnapPoint={direction === 'bottom' ? shownSnap : undefined}
        container={target}
        direction={direction}
        // The left panel (≥md) has no handle and no snap points, so restricting
        // drag to the (absent) handle makes it undraggable — dismiss stays Back
        // only. The mobile bottom sheet keeps its full-panel snap-drag.
        handleOnly={direction === 'left'}
        // The box vaul measures snap points against — the frame, or the window.
        // Deliberately NOT `target`: that is the portal target, which embedded is
        // the `display: contents` theme root and measures 0×0. See the note in
        // `Drawer.tsx`.
        measureAgainst={frameElement()}
        setActiveSnapPoint={direction === 'bottom' ? setShownSnap : undefined}
        snapPoints={direction === 'bottom' ? shownSnapPoints : undefined}
        wide={wide}
        onOpenChange={(o) => {
          if (o) return
          if (direction === 'bottom') {
            sheetStore.send({ type: 'VAUL_CLOSED', echo: shownSnapPoints[0] ?? null })
          }
          control.dismiss()
        }}
      >
        {sheet}
      </Drawer>
      {filterDrawer}
      {submitPanel}
    </DrawerControlContext.Provider>
  )
}
