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

import { geojsonQuery, regionsQuery } from '@/config/api'
import { useActorSelector } from '@/hooks/use-actor-selector'
import { useExpansion } from '@/hooks/use-expansion'
import { useLandingView } from '@/hooks/use-landing-view'
import { useLocale } from '@/hooks/use-locale'
import { Drawer, DrawerContent, DrawerSlotsProvider } from '@/components/atoms/Drawer'
import { ResetErrorBoundary } from '@/components/molecules'
import { ClientGate } from '@/config/client-gate'
import {
  MIN_MAP_STRIP_PX,
  SHEET_OPEN_PX,
  SHEET_PEEK_PX,
  WIDE_SNAP,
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
  countryCodeOf,
  countryOfPath,
  isCalendarFullWidth,
  isFilterOverlay,
  isOnline,
  isSubmitOverlay,
  type SubmitEntry,
  passablePlaces,
  placePathsOf,
  resolveStack,
  submitTitleKey,
} from '@/lib/shape'
import { NO_BUTTONS } from '@/hooks/use-filter-buttons'
import { SHOW_MAP_CLEARANCE, ShowMapButton, useFocusOnHide } from '@/views/ShowMapButton'
import { listenForSheetMoves, wakesSheetLoop } from '@/views/DrawerStack/sheet-wake'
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

// The two views most visitors never open, split out of the eager graph (issue #96): the calendar
// owns its Month and Week, registration react-hook-form plus the resolver. The right two, because
// neither can be the first thing on screen by accident — each is reached by a press or a deep
// link, while every view that CAN be the entry point stays eager.

// Minted per attempt, and together, for the reason `EventView.tsx` spells out (issue #89): one
// reset serves one boundary, and a fresh `lazy` for a view that did not fail costs nothing.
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

// The whole drawer navigation, derived purely from the pathname. ONE persistent vaul drawer holds
// the active (top) view: DrawerStack owns the DrawerContent and views are just its inner content,
// so navigating never remounts or re-slides the drawer — the inner content cross-fades instead.
// The one view with no parent (CountriesView) collapses to its peek. Direction is left at ≥md.
//
// `inline` is the inline embed's content column: the same stack and the same views, in the page's
// own flow, with no drawer and no sheet. `view` stands in for the routed view while the route is
// its `path`, so a story can preview one view with its own props in the real sheet.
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
  const { t, locale } = useLocale()
  // Read unconditionally, like every other seam consumer: with no surface above this
  // component, it is the no-op provider, and the Escape ladder below simply ends where
  // it always did.
  const { expanded, collapse } = useExpansion()
  // A sheet over a map: every snap, peek and camera-cover behaviour below needs one. Only the
  // inline column has none — a map-less atlas is always inline (`App`).
  const sheeted = !inline
  const queryClient = useQueryClient()
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  // How wide the WIDGET is, not the screen (issue #107). `container` is the inline content column;
  // in map mode there is no such element but there can be a FRAME — the expanded dialog — which is
  // the honest answer to "does a 384px side panel leave usable space beside it?", because the panel
  // sits inside it. With neither, the viewport. Provided from above on a map, so nothing disagrees.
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
  // Whether the sheet stands at its highest stop, near full, from the same loop.
  const [atTop, setAtTop] = useState(false)
  const sheetOriginRef = useRef<HTMLDivElement>(null)
  // The lazy components ARE the retry state — the boundary's reset swaps in fresh ones.
  // Same shape, and the same reasoning, as EventView's `EventDetails`.
  const [secondary, setSecondary] = useState(loadSecondaryViews)

  const entries = useMemo(() => resolveStack(location.pathname), [location.pathname])
  // Filters over the full-width calendar (map mode) are a separate modal drawer OVER the
  // still-mounted calendar — right at ≥md, a bottom sheet on mobile — so the calendar stays the
  // base view and the trailing `filters` entry peels off into the overlay below. Inline keeps the
  // plain replace-stack behaviour: an overlay belongs to a sheet over a map.
  const filterOverlay = isFilterOverlay(entries, sheeted)

  // Through `baseStackEntry`, so `top.path` is provably `topViewKey(location.pathname, hasMap)`:
  // `useFrameOnTop` compares itself against that key to tell whether it is still the view on top,
  // and the two agreeing is what makes the comparison mean anything. Inline they part only on a
  // filters, add or correct route, and none of those views frames the map through that hook.
  const top = baseStackEntry(entries, sheeted) ?? null
  // The calendar's Month is the one full-width view: it fills the widget, minus the floating
  // margins, instead of the 384px left panel (the Drawer `wide` variant). Its Week is one column
  // and keeps the panel, so the map stays in view. `isWide` is here because the wide panel exists
  // only above the crossing (#331).
  const wide = isCalendarFullWidth(top, isWide)
  // The caches Back's climb reads are read, never observed: this component stays mounted all
  // session, and an observer would keep the wholesale caches from ever being collected.
  // `cachesFilled` re-reads them when either arrives, since a deep link renders this before they do.

  // ⚠ The cache notifies synchronously while another component's render builds or observes a
  // query, so the re-read waits a microtask: read there, a change since this component last
  // rendered would schedule its update inside the other render. A query with no data reads as 0.
  const cachesFilled = useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        queryClient.getQueryCache().subscribe(() => queueMicrotask(onChange)),
      [queryClient],
    ),
    () =>
      `${queryClient.getQueryState(regionsQuery().queryKey)?.dataUpdatedAt ?? 0}:${
        queryClient.getQueryState(geojsonQuery(locale).queryKey)?.dataUpdatedAt ?? 0
      }`,
  )
  // Both caches, read once for every reader below, since `cachesFilled` is what re-reads them and
  // a second read of either would have to restate that trigger.
  const caches = useMemo(
    () => ({
      regions: queryClient.getQueryData<RegionNode[]>(regionsQuery().queryKey),
      feed: queryClient.getQueryData<Geojson>(geojsonQuery(locale).queryKey),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cachesFilled` is the re-read trigger for caches nothing here observes
    [queryClient, cachesFilled, locale],
  )
  // The places a climb passes over walk every class in the feed, and the place paths build a Map
  // of the whole region tree, so both are worked out per feed rather than per navigation.
  const climb = useMemo(() => {
    const { feed, regions } = caches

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
  }, [caches])
  const landing = useLandingView()
  const step = useMemo(() => backStep(location, { ...climb, landing }), [location, climb, landing])
  // The country on screen, kept through the routes that name none (search, calendar), so the
  // place search a country page opens stays in that country. The world view clears it.
  const setBrowsedCountry = useBrowsedCountry((s) => s.setCode)

  useEffect(() => {
    const country = countryOfPath(location.pathname, caches.regions)

    if (!location.pathname.split('/')[1] || country) {
      setBrowsedCountry(countryCodeOf(country))
    }
  }, [location.pathname, setBrowsedCountry, caches.regions])

  const canCollapse = sheeted && direction === 'bottom'

  // How tall the top view opens on a phone (`sheetOpening` says why each one does).
  const opening = sheetOpening(top?.kind)
  const classView = top?.kind === 'event'
  const followsContent = opening === 'fit' || opening === 'open'
  // Keys the open stop per class, so class B tapped after class A opens at B's own fit.
  const openedClass = classView ? location.pathname : null
  const { fit, fold: measuredFold } = useFitSnap(canCollapse && followsContent, location.pathname)
  const fold = classView ? (heldFoldPx(snap) ?? measuredFold) : null
  const ladder = useMemo(
    () => sheetLadder({ classView, fit, fold, opening }),
    [classView, fit, fold, opening],
  )
  const { points: snapPoints } = ladder
  const openSnap = followsContent ? FIT_SNAP : opening === 'home' ? HOME_SNAP : OPEN_SNAP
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

  // The sheet's near-full stop covers all but the corner's top edge, which would show as a row of
  // slivers above it; everywhere else a drawer leaves the corner clear or covers it whole, and the
  // inline column is no sheet. So any sheet that tall hides the corner, and the filters, a form
  // over the page, also dim what is left of the map above them.
  const dimmed = canCollapse && sheetTall && top?.kind === 'filters'
  const cornerHidden = canCollapse && sheetTall
  // On a list raised all the way, "Show map" lowers it to its peek; below that, the map above it
  // is the way back. Not on a class, its sign-up, the filters or the add-a-class flow, whose own
  // footers hold the bottom of the screen.
  const showMap = canCollapse && atTop && !NO_BUTTONS.has(top?.kind ?? '')
  const setCornerHidden = useMapCorner((s) => s.setHidden)

  // ⚠ Before the focus hand-off below: effects run in order, and the corner shows the moment the
  // store says so (`MapCorner`), so "Close map" in it can take focus in the same pass.
  useEffect(() => {
    setCornerHidden(cornerHidden)

    return () => setCornerHidden(false)
  }, [cornerHidden, setCornerHidden])

  // A keyboard press of "Show map" lands on "Close map" once the sheet is down, or on the sheet.
  const armShowMapFocus = useFocusOnHide(showMap, () => {
    const dialog = overlayContainer()

    return (
      dialog?.querySelector<HTMLElement>('[data-sy-close-map]') ??
      dialog?.querySelector<HTMLElement>('[data-vaul-drawer]')
    )
  })

  // Mirrors the active sheet's live top onto the sheet itself, every frame, so what reads it tracks
  // a drag without waiting for the snap to settle (map plus mobile only). Inside the transformed
  // sheet `position: fixed` resolves against the sheet, so this is what offsets EventView's sticky
  // register bar to the viewport edge (issue #52, WS4), and what tells ViewLayer it is at its peek.

  // No `build.target` raise retires this loop: `anchor()` is valid only in inset properties, and
  // `Fallbacks`' `CENTERED_BODY` reads this variable in `max-height`, so that consumer keeps the
  // loop running however high the floor goes.
  useEffect(() => {
    // Runs for every bottom-sheet view, the root included: the sticky register bar only exists
    // above the root, but the error and loading bodies centre themselves within the VISIBLE sheet,
    // and a cold `['countries']` read can fail too. Without the variable they centre inside an
    // `h-dvh` body whose top 356px alone is on screen — invisible, which is issue #89's own bug.
    if (!canCollapse) return
    let raf = 0
    let still = 0
    let last = Number.NaN
    // Looked up lazily — the sheet mounts with this effect — and cached, with `isConnected` as the
    // guard: two elements carry `[data-vaul-drawer]`, the main sheet and the filter overlay, so a
    // resize across md can leave this holding an overlay that later detaches and measures `top: 0`.

    // ⚠ **Scoped to this widget's own portal target, not `document`.** Both drawers portal through
    // `overlayContainer()` — the frame, or the theme root — never `document.body`. A document-wide
    // query reaches the HOST's DOM, and vaul is a common shadcn dependency: a drawer of theirs,
    // earlier in document order, would win, and this would write `--sy-sheet-top` onto a host node.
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
        // The frame comes from the node the overlay module already tracks, never a
        // `document.querySelector('[data-sy-frame]')`: that searches the HOST's whole document, so
        // an element of theirs carrying the attribute would win on document order. Its rect is read
        // per frame — the dialog's top follows the host's header — but the lookup is a module read.

        // ⚠ Guarded, like every host-DOM read in this app: hosts patch `getBoundingClientRect`
        // (consent wrappers, anti-fingerprinting extensions). A THROW would kill the loop
        // permanently, since the `raf =` below would never run, then re-throw into the host's
        // `window.onerror` on every wake. A `NaN` is worse — the loop never parks, flushing layout.
        let top = Number.NaN
        let box = 0

        try {
          // ⚠ Read against a `fixed` origin on the same layer, not against the viewport. While the
          // iOS keyboard is up Safari pans the page, and a lone rect read shifts by that pan, then
          // parks on it — nothing fires when a pan ends, and the Register bar it offsets (as
          // `bottom:`) stays stranded mid-screen. Both rects shift together, so the difference holds.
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
          // ViewLayer hides what the peek cannot show off this attribute, and the header's controls
          // read `collapsed`, the same boolean. The setter bails out on an unchanged value, so this
          // re-renders once per crossing, not once per frame.
          const atPeekNow = box - top < SHEET_PEEK_PX + 8

          sheet.toggleAttribute('data-sy-peek', atPeekNow)
          setAtPeek(atPeekNow)
          setSheetTall(top < MIN_MAP_STRIP_PX)
          setAtTop(top <= box * (1 - WIDE_SNAP) + 8)
        }
      }

      // Parks once the sheet has held still, and lets the events that can move it wake the loop
      // back up. Reading `getBoundingClientRect` forces a style/layout flush, so an always-on loop
      // would spend the map's frame budget on exactly the most constrained devices — and the sheet
      // stays stationary for almost all of a session.
      raf = still > IDLE_FRAMES ? 0 : requestAnimationFrame(tick)
    }

    // Only this widget's OWN events wake it: the pointer listener sits on the host page's document,
    // where a composed pointer event arrives, so an unfiltered handler would restart the loop on any
    // click anywhere on the embedding page. `wakesSheetLoop` owns that filter and why it reads the
    // composed path; `listenForSheetMoves` says where the rest listen.
    const wake = (event?: Event) => {
      if (!wakesSheetLoop(event, sheet)) return

      still = 0
      raf ||= requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)

    const stopListening = listenForSheetMoves(overlayContainer() ?? document, wake)

    return () => {
      cancelAnimationFrame(raf)
      stopListening()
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

  // Back, swipe and Esc all run this, and Back's label reads the same `step`. With in-widget
  // history it goes chronologically back, restoring the prior camera; otherwise it climbs, since
  // `navigate(-1)` there would take the HOST page back. The root view collapses to its peek.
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
  // invisible body. The camera alone stays on the logical stop (`sheetCover`), where it settles.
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

  // Suspense sits OUTSIDE the boundary, so a lazy view's chunk load suspends into `DrawerLoading`
  // — the shared chrome over view-shaped placeholders — and only a FAILED load throws inward. A
  // first open of the calendar or register therefore never flashes blank or unstyled: the drawer's
  // identity is on screen from the first frame, and only its body arrives late (#96).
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
          {/* Safe today only because FilterView reads exclusively through non-suspense
              `useQuery`, and nothing structural keeps it that way. A throw that escaped here
              once reached the app-level boundary and blanked the whole widget (issue #89). */}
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
