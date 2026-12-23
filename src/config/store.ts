import type {
  FixIntent,
  ListingDraft,
  ListingReport,
  ListingSender,
  ListingStep,
  OpenedListing,
} from '@/lib/event-submission'
import type { ApproxLocation } from '@/lib/approx-location'
import type { Feature } from 'geojson'

import { create } from 'zustand'

import { EMPTY_REPORT } from '@/lib/event-submission/empty-report'
import {
  markGeolocationDismissed,
  parseApproxLocation,
  readGeolocationDismissed,
} from '@/lib/approx-location'

// ===== VIEW STATE ===== //

// This is a point the map emphasizes with a sprite.
// The committed `selection`, from `frameEvent`, and the transient `hover`, from `highlightEvent`, share this shape.
export type MapPoint = {
  latitude: number
  longitude: number
  /**
   * A listing with no point of its own: online, standing at its place (`onlinePlaces`), or in
   * person with no real place — resting, or a street that names none, which the map treats alike.
   * Selected or hovered it is its area marker with that kind's glyph, and selected, its ring.
   * Absent for a class with a venue, which is its pin.
   */
  kind?: 'online' | 'approximate'
  /** The point is an in-person class's too, so the marker steps aside from that pin (`layers.ts`). */
  onVenue?: boolean
}

/**
 * The country or state a page framed: the map outlines it and fades the rest. A country is drawn
 * from Mapbox's country tileset by its ISO code, a state from its own SahajCloud shape.
 *
 * ⚠ **Both arms are identifiers, never geometry.** Every camera snapshot carries a copy of this
 * (`CameraSnapshot`, `MAX_SNAPSHOTS` of them), and a state's shape runs to tens of kilobytes. The
 * map reads it from `regionShapeQuery`.
 */
export type MapFocus = { level: 'country'; countryCode: string } | { level: 'region'; id: number }

type ViewState = {
  zoom: number
  latitude: number
  longitude: number
  selection?: MapPoint | null
  hover?: MapPoint | null
  boundary?: Feature
  focus?: MapFocus | null
}

type ViewAction = {
  setViewState: (viewState: ViewState) => void
  setSelection: (selection: ViewState['selection']) => void
  setHover: (hover: ViewState['hover']) => void
  setBoundary: (bounds: ViewState['boundary']) => void
  setFocus: (focus: ViewState['focus']) => void
}

export const useViewState = create<ViewState & ViewAction>((set) => ({
  latitude: 0,
  longitude: 0,
  zoom: 0,
  selection: null,
  hover: null,
  setViewState: (viewState) => set(() => ({ ...viewState })),
  setSelection: (selection: ViewState['selection']) => set(() => ({ selection })),
  setHover: (hover: ViewState['hover']) => set(() => ({ hover })),
  setBoundary: (boundary: ViewState['boundary']) => set(() => ({ boundary })),
  setFocus: (focus: ViewState['focus']) => set(() => ({ focus })),
}))

// Search filters no longer live here.
// The URL query is their single source of truth now, through `src/hooks/use-filters.ts`, `filtersToParams`, and `filtersFromParams`.
// So a filtered view stays linkable.
// The map and the list both read the filters with `useEventFilters`.

// ===== CAMERA HISTORY ===== //

// This is a remembered camera, keyed by `location.key`.
// So going back restores the exact viewport the user left, instead of re-deriving it from the region or event.
// The app captures it at navigation time, through the `Link` atom and `useAtlasNavigate`, before any new framing runs.
// So it never races the incoming view's frame.
// `useFrameOnTop` reads it on a POP navigation.
// `location.key` stays stable per history entry, so browser back and forward hit the same snapshot for free.
export type CameraSnapshot = Pick<
  ViewState,
  'zoom' | 'latitude' | 'longitude' | 'selection' | 'boundary' | 'focus'
>

type CameraHistoryState = {
  snapshots: Record<string, CameraSnapshot>
  save: (key: string, camera: CameraSnapshot) => void
  read: (key: string) => CameraSnapshot | undefined
}

// This bounds the history, so a long-lived embedded session cannot grow it without limit.
// The limit is far more than back and forward ever reach through.
// The oldest-inserted entry evicts first, by object key order.
// This is fine, since a restore always targets a recent entry.
const MAX_SNAPSHOTS = 50

// Navigation handlers and the frame effect access this store imperatively, through `getState`.
// No render subscribes to it.
// So writing a snapshot never re-renders the map.
export const useCameraHistory = create<CameraHistoryState>((set, get) => ({
  snapshots: {},
  save: (key, camera) =>
    set((state) => {
      const snapshots = { ...state.snapshots, [key]: camera }
      const keys = Object.keys(snapshots)

      if (keys.length > MAX_SNAPSHOTS) delete snapshots[keys[0]]

      return { snapshots }
    }),
  read: (key) => get().snapshots[key],
}))

type CameraTarget = Pick<CameraSnapshot, 'zoom' | 'latitude' | 'longitude'>

/**
 * Where a camera move in flight will end, or `null` when the map is at rest.
 *
 * `useViewState` mirrors the camera only when the map STOPS moving. So during a fly it still
 * holds the place the fly left. Someone who clicks during the fly-back from a class, a
 * natural thing to do, would have that old place remembered as the camera of the screen
 * they are on. Going back later flies them there, with the list saying somewhere else.
 * Non-reactive, like the history itself: nothing renders from it.
 */
export const useCameraTarget = create<{ target: CameraTarget | null }>(() => ({ target: null }))

/**
 * This snapshots the camera, from `useViewState`, under a history key: the destination of a
 * fly in flight if there is one, because that is the place this screen is showing.
 * The app calls it right before an in-widget push.
 * So a later POP back to that entry can restore the camera.
 */
export const rememberCamera = (key: string): void => {
  useCameraHistory.getState().save(key, currentCamera())
}

/** The camera this screen is showing, as `rememberCamera` snapshots it. */
export const currentCamera = (): CameraSnapshot => {
  const { zoom, latitude, longitude, selection, boundary, focus } = useViewState.getState()
  const camera = useCameraTarget.getState().target ?? { zoom, latitude, longitude }

  return { ...camera, selection, boundary, focus }
}

// ===== CAMERA SETTLED ===== //

/**
 * Whether the camera has been commanded yet this session. `<ReactMapGL>` is uncontrolled and takes
 * no `initialViewState`, so it boots at `[0, 0]` zoom 0: the first command JUMPS rather than flies
 * (`use-mapbox.ts`), since a `flyTo` from zoom 0 arcs across the planet, and the map stays hidden
 * until then (`Map.tsx`) so the world frame is never painted. Every later transition still flies.
 */
type CameraSettled = {
  settled: boolean
  markSettled: () => void
  forgetSettled: () => void
}

/**
 * ⚠ **This is not `isEntry`.** `isEntry` is `atlasDepth(location) === 0`, true both for a fresh deep
 * link and for a structural climb, so dismissing an event up to its region an hour into a session
 * would jump, breaking the rule that every in-app level transition flies one tuned arc.
 *
 * ⚠ **This flag lives here, not beside `usePaddingState` in `use-mapbox.ts`.** That module imports
 * react-map-gl and this one is eager, so an eager reader of the flag there would put react-map-gl
 * in every embed's payload (`use-map-controller.tsx`).
 */
export const useCameraSettled = create<CameraSettled>((set) => ({
  settled: false,
  // This is idempotent by identity, not only by value.
  // Every camera command calls this function.
  // A `set` call that returned a fresh object each time would notify subscribers.
  // That would re-render the map on every pan and zoom, for a boolean that stopped changing after the first call.
  markSettled: () => set((state) => (state.settled ? state : { settled: true })),
  /**
   * ⚠ **Not housekeeping. Without it, both fixed defects come back on the second view.** This store
   * is module-global and the map is not: the inline embed swaps its own map for the expanded one
   * and back, so a stale `true` would meet a map freshly mounted at `[0, 0]` zoom 0 — no curtain,
   * a painted world frame, and a first framing that flies across the planet. The unmount calls it.
   */
  forgetSettled: () => set((state) => (state.settled ? { settled: false } : state)),
}))

// ===== CALENDAR POSITION ===== //

// This holds the day the calendar's Month has in view: its month, and on a phone the day whose
// classes it lists. The store keeps it so applying a filter or opening a class and coming back
// does not reset the Month to today. The view itself lives in the URL (`/calendar/week`), with the
// Week's dates. This state is session-scoped and clears on reload.
type CalendarPositionState = {
  date: string | null
  setDate: (date: string) => void
}

export const useCalendarPosition = create<CalendarPositionState>((set) => ({
  date: null,
  setDate: (date) => set(() => ({ date })),
}))

// ===== RESULTS REVEAL ===== //

// How much of the search results list is revealed: the row count, and whether the distant segment
// beyond the distance boundary has been reached. Session-scoped, and a store rather than component
// state because the drawer stack REMOUNTS views. `key` names the result set the counts describe, so
// a list reading a different key simply IS the first page — no call site needs to call a reset.
type ResultsRevealState = {
  key: string
  shown: number
  showAll: boolean
  revealMore: (key: string, next: { shown: number; showAll: boolean }) => void
}

export const useResultsReveal = create<ResultsRevealState>((set) => ({
  key: '',
  shown: 0,
  showAll: false,
  revealMore: (key, next) => set(() => ({ key, shown: next.shown, showAll: next.showAll })),
}))

// ===== REPORT MODAL ===== //

// The open state for the report-issue modal (issue #79), deliberately NOT part of the URL-driven
// drawer stack: it never appears in the URL, `resolveStack` never sees it, and opening or closing
// it neither pushes nor pops history. A store because its two triggers live in unrelated subtrees
// and both must reach a modal host mounted OUTSIDE the ErrorBoundary rendering them.
type ReportModalState = {
  open: boolean
  /** This carries whatever was thrown, when an error CTA opens the modal, into the report context. */
  error: string | null
  openReport: (error?: string | null) => void
  closeReport: () => void
}

export const useReportModal = create<ReportModalState>((set) => ({
  open: false,
  error: null,
  openReport: (error) => set(() => ({ open: true, error: error ?? null })),
  // This also clears the error.
  // So a later open cannot inherit the error context of an earlier, unrelated report.
  closeReport: () => set(() => ({ open: false, error: null })),
}))

// ===== APPROXIMATE LOCATION ===== //

// Where the visitor roughly is: the default export of `/geo.js` (`lib/approx-location.ts`), or
// `null` without one, set once before the first render. A store so the visitor's own answer can
// join it — `dismissed`, their X on the guessed town, kept for the browser session, so the town is
// not offered again and the country list stops putting their country first.
type ApproxLocationState = {
  location: ApproxLocation | null
  dismissed: boolean
  dismiss: () => void
}

export const useApproxLocation = create<ApproxLocationState>((set) => ({
  location: null,
  dismissed: readGeolocationDismissed(),
  dismiss: () => {
    markGeolocationDismissed()
    set({ dismissed: true })
  },
}))

/** Takes the location from `/geo.js`'s default export, read before the first render. */
export const bootApproxLocation = (geo: unknown): void =>
  useApproxLocation.setState({ location: parseApproxLocation(geo) })

// ===== REGISTRATION DRAFT ===== //

// In-progress registration values, hoisted out of the form so a drawer remount — the md-crossing
// direction remount — cannot drop a half-filled one. Scoped to one event at a time, cleared on
// submit or when a different event's form opens. The form reads and writes through `getState()`,
// to avoid a loop between watching and writing the store.
type RegistrationDraftState = {
  eventId: number | null
  values: Record<string, unknown>
}

type RegistrationDraftAction = {
  setDraft: (eventId: number, values: Record<string, unknown>) => void
  clearDraft: () => void
}

export const useRegistrationDraft = create<RegistrationDraftState & RegistrationDraftAction>(
  (set) => ({
    eventId: null,
    values: {},
    setDraft: (eventId, values) => set(() => ({ eventId, values })),
    clearDraft: () => set(() => ({ eventId: null, values: {} })),
  }),
)

// ===== LISTING DRAFT ===== //

// The add-a-class and correction flows (#147): the listing and the step panel both read it, and
// it survives the md-crossing remount. `key` names the route (`add:/gb/london`, `correct:507`).
// A value, not an import: `lib/event-submission` stays out of the eager graph this store is in.
export const EMPTY_SENDER: ListingSender = { email: '', note: '' }

type ListingDraftState = {
  key: string | null
  /** The history entry the session opened on: a remount keeps it, reopening the flow does not. */
  entry: string | null
  draft: ListingDraft | null
  /** What a correction opened as, so only what changed is sent. */
  base: ListingDraft | null
  sender: ListingSender
  step: ListingStep
  /** Whether review has been reached, after which a step returns straight to it. */
  reviewed: boolean
  /** The answer to "What needs fixing?" being worked on. */
  intent: FixIntent | null
  /** A correction's report: what no field holds, for our admins. */
  report: ListingReport
  /** Ids of the listed classes the sender said this new one is not, for the admins' note. */
  distinct: number[]
  /** Set once a submission resolves. Nothing reads the row back, so this is the whole receipt. */
  sent: boolean
}

type ListingDraftAction = {
  start: (session: { key: string; entry: string }, opened: OpenedListing) => void
  update: (patch: Partial<ListingDraft>) => void
  setSender: (patch: Partial<ListingSender>) => void
  setStep: (step: ListingStep) => void
  /** Records an answer to "What needs fixing?" and opens the step it names. */
  answer: (intent: FixIntent, step: ListingStep) => void
  setReport: (patch: Partial<ListingReport>) => void
  /** Records that the new class is none of `ids`. Answering again adds to the answer. */
  markDistinct: (ids: number[]) => void
  markSent: () => void
}

export const useListingDraft = create<ListingDraftState & ListingDraftAction>((set) => ({
  key: null,
  entry: null,
  draft: null,
  base: null,
  sender: EMPTY_SENDER,
  step: 'where',
  reviewed: false,
  intent: null,
  report: EMPTY_REPORT,
  distinct: [],
  sent: false,
  start: ({ key, entry }, { draft, base, step }) =>
    set(() => ({
      key,
      entry,
      draft,
      base: base ?? null,
      sender: EMPTY_SENDER,
      step,
      reviewed: step === 'review',
      intent: null,
      report: EMPTY_REPORT,
      distinct: [],
      sent: false,
    })),
  setSender: (patch) => set((state) => ({ sender: { ...state.sender, ...patch } })),
  update: (patch) => set((state) => (state.draft ? { draft: { ...state.draft, ...patch } } : {})),
  setStep: (step) => set((state) => ({ step, reviewed: state.reviewed || step === 'review' })),
  answer: (intent, step) => set(() => ({ intent, step })),
  setReport: (patch) => set((state) => ({ report: { ...state.report, ...patch } })),
  markDistinct: (ids) => set((state) => ({ distinct: [...new Set([...state.distinct, ...ids])] })),
  markSent: () => set(() => ({ sent: true })),
}))

type SheetCoverState = {
  /** What the phone sheet covers of the map, in px, or null where there is no bottom sheet. */
  bottom: number | null
  setBottom: (bottom: number | null) => void
}

/**
 * The drawer resolves its active snap to this and the map camera reads it, so a framed pin clears
 * the sheet at whatever height the sheet is actually at.
 * Neither side renders the other's context, and the drawer must not import the map's hooks.
 */
export const useSheetCover = create<SheetCoverState>((set) => ({
  bottom: null,
  setBottom: (bottom) => set(() => ({ bottom })),
}))

type MapTopCoverState = {
  /** What floats over the map's top edge, in px down from it, or null where nothing does. */
  top: number | null
  setTop: (top: number | null) => void
}

/**
 * The filter row floating over the full map publishes what it covers, and the camera pads around
 * it, so a fit, a fly and `isPointVisible` all keep a pin out from under those buttons.
 * Like `useSheetCover`, neither side renders the other's context.
 */
export const useMapTopCover = create<MapTopCoverState>((set) => ({
  top: null,
  setTop: (top) => set(() => ({ top })),
}))

type MapCornerState = {
  /** True where something over the map leaves its corner no clean place to show. */
  hidden: boolean
  setHidden: (hidden: boolean) => void
}

/**
 * Hides the map's whole top-right corner (`Mapbox/MapCorner`): the filter buttons it holds, and
 * the credits. Whatever covers the map decides, and the corner draws itself; like
 * `useSheetCover`, neither side renders the other's context.
 */
export const useMapCorner = create<MapCornerState>((set) => ({
  hidden: false,
  setHidden: (hidden) => set(() => ({ hidden })),
}))

type BrowsedCountryState = {
  /** ISO alpha-2 of the last country page shown, or undefined after the world view. */
  code: string | undefined
  setCode: (code: string | undefined) => void
}

/**
 * The country the visitor was last looking at, for the place search's country scope. Search is a
 * route of its own (`/search`), so by the time its field is on screen the URL no longer names the
 * country page it was opened from. `DrawerStack` records it, since it sees every route.
 *
 * Not the URL, and not `?cc`, though both carry a country. The URL holds what a link must
 * reproduce for whoever opens it, and where the reader came from is not that: a shared `/search`
 * link would pin the recipient's suggestions to a country they never browsed. `?cc` answers a
 * different question — the country of the place that WAS searched, written once a place is
 * picked — and it is already ahead of this one in `MapSearch`'s fallback chain.
 */
export const useBrowsedCountry = create<BrowsedCountryState>((set) => ({
  code: undefined,
  setCode: (code) => set(() => ({ code })),
}))
