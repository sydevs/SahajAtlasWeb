import type { LngLatBoundsLike } from 'mapbox-gl'
import type { Bounds, EventSlim } from '@/types'
import type { OnlinePlace } from '@/lib/shape'
import type { MapController } from './use-map-controller'

import { type ReactNode, useCallback, useEffect, useMemo, useRef } from 'react'
import { bboxPolygon } from '@turf/bbox-polygon'

import { MapControllerContext } from './use-map-controller'

import { mapSize, useMapbox, usePaddingState } from '@/hooks/use-mapbox'
import { useOnlinePlaces } from '@/hooks/use-online-places'
import { type MapPoint, useMapTopCover, useSheetCover, useViewState } from '@/config/store'
import { APPROXIMATE_RADIUS_KM } from '@/components/organisms/Mapbox/layers'
import { approxBounds } from '@/lib/geo'
import {
  SHEET_OPEN_PX,
  WidgetWidthContext,
  sheetBoxHeight,
  sheetCap,
  useIsWide,
} from '@/config/responsive'
import { type FitOptions, eventFrameZoom, hasMapPoint, worldViewCamera } from '@/lib/camera'
import { hasApproximatePlace, isOnline } from '@/lib/shape'
import { frameElement } from '@/lib/overlay'
import { focusOf, regionFrame } from '@/lib/region-shape'

// **`DRAWER_W_PX` is one half of a pair. See the other half before you change it.** The drawer's
// actual width is the `384px` fallback in `w-[var(--sy-drawer-w,384px)]`
// (`components/atoms/Drawer/Drawer.tsx`), which the Tailwind JIT needs as a literal, so the two
// move by hand and `use-map-controller.test.ts` scans both files for a mismatch.

// ⚠ The pair is in px, never rem: a host restyling its root font size (`html { font-size: 62.5% }`)
// shrank a `22rem` panel to 220px while this padding still reserved 352 (#238). A host overriding
// `--sy-drawer-w` could still desync them, and resolving that variable at runtime is refused: it
// would put a DOM read in the map's hot path for an override that is not yet a supported feature.
const DRAWER_W_PX = 384
// The phone sheet's open height is only a fallback (`SHEET_OPEN_PX`): the stack publishes what
// the sheet actually covers, and the floating filter row publishes its own cover the same way
// (`useMapTopCover`). Padding for the peek alone centred a framed place on map the open sheet
// hides, and on /fr/paris the classes listed first sat under it.
const MAP_MARGIN = 20

// An event frames at `EVENT_ZOOM`, a venue no closer than `VENUE_MAX_ZOOM`, 2 levels wider, so
// clicking an event from its region is always a zoom-in, never a jarring zoom-out. A city, region
// or country fits no closer than `AREA_MAX_ZOOM`.
const EVENT_ZOOM = 15
const VENUE_MAX_ZOOM = 13
const AREA_MAX_ZOOM = 11.5
// The MOST room a fit leaves past its edge events, and past a selected ring's edge, over the
// panel's own padding. `fitBoundsOptions` spends a share of the map instead wherever that is less,
// so 48 binds only above 2400px of free axis and 16 above 800px — the ring's on any desktop map
// wider than about 1224px, the region's on an ultrawide or a 4K.
const REGION_FIT_PADDING = 48
const RING_FIT_PADDING = 16
// The least room a fit leaves at the top above the base padding, however small the map. A pin is
// drawn 32px tall from its point (`markers.ts`: 38px of art at `PIN_SIZE`), so 16 keeps one
// standing on the place's northern edge whole. What floats over that edge is the padding's
// business below. `pin-popover.ts`'s `ABOVE_PIN_PX` is a card's clearance over the unscaled art.
const FIT_MIN_TOP = 16

type PointedEvent = Pick<EventSlim, 'id' | 'address' | 'eventType' | 'inactive' | 'schedule'>

// The map point an event emphasizes, shared by `frameEvent` (which commits it to `selection`) and
// `highlightEvent` (which only sets `hover`), so the two cannot derive it differently. An online
// class stands at its place (`onlinePlaces`) whatever address it carries, since the map draws it
// there; `hasMapPoint` is the one test for a venue's point, and `useFrameEventOnTop` reads it too.
const eventPoint = (
  event: PointedEvent,
  places: ReadonlyMap<number, OnlinePlace> | null | undefined,
): MapPoint | null => {
  if (isOnline(event)) {
    const place = places?.get(event.id)

    if (!place) return null
    const [longitude, latitude] = place.point

    return { latitude, longitude, kind: 'online', onVenue: place.onVenue }
  }
  if (!hasMapPoint(event)) return null

  const { latitude, longitude } = event.address

  // A class resting and one whose street names no place are one kind on the map (owner, 2026-12-03).
  return hasApproximatePlace(event)
    ? { latitude, longitude, kind: 'approximate' }
    : { latitude, longitude }
}

/**
 * This is the Mapbox-backed camera provider.
 * It is split out of `use-map-controller.tsx`, so that module can stay free of `react-map-gl`.
 * See the warning at the top of that module.
 * The app reaches this provider only through the lazy interface modules, so the eager graph
 * never loads this provider or mapbox-gl.
 *
 * `inline` is the inline embed's own map, which no drawer covers, so it writes no drawer padding:
 * the store's margin-only default is its padding. A drawer's provider gives that default back
 * when it unmounts or turns inline, so the expanded map's drawer padding cannot outlive it.
 */
export function MapboxControllerProvider({
  children,
  inline = false,
}: {
  children: ReactNode
  inline?: boolean
}) {
  const { mapbox, padding, moveMap, fitBounds: fitPadded, isPointVisible, flyTo } = useMapbox()
  const setPadding = usePaddingState((s) => s.setPadding)
  const setSelection = useViewState((s) => s.setSelection)
  const setHover = useViewState((s) => s.setHover)
  const setBoundary = useViewState((s) => s.setBoundary)
  const setFocus = useViewState((s) => s.setFocus)
  const sheetCover = useSheetCover((s) => s.bottom)
  const topCover = useMapTopCover((s) => s.top)
  // The box the map actually occupies: the frame once the expanded dialog has taken the containing
  // block (#169), else the viewport. **It must be the same box `DrawerStack` measures**, since the
  // camera pads around the panel that box decides, so this provider measures it and publishes
  // `WidgetWidthContext`. Inline it provides nothing — there `DrawerStack` measures its own box.
  const isWide = useIsWide(frameElement())
  // A ref, not a dependency: the controller's identity is what every view's framing effect keys
  // on, so the places arriving must not re-frame them. `useFrameEventOnTop` keys on its own place.
  const places = useRef<ReadonlyMap<number, OnlinePlace> | null | undefined>(undefined)

  places.current = useOnlinePlaces()

  // Keep the drawer's known footprint out of the usable camera area.
  useEffect(() => {
    if (inline) return

    const sheet = Math.min(sheetCover ?? SHEET_OPEN_PX, sheetCap(sheetBoxHeight(frameElement())))

    setPadding({
      left: MAP_MARGIN + (isWide ? DRAWER_W_PX : 0),
      right: MAP_MARGIN,
      top: MAP_MARGIN + (topCover ?? 0),
      bottom: MAP_MARGIN + (isWide ? 0 : sheet),
    })
  }, [inline, isWide, sheetCover, topCover, setPadding])

  // Its own effect, so the default comes back when the drawer padding stops and at no other time.
  // Sharing the effect above restored it on every `isWide` and `sheetCover` change — twice per
  // sheet drag.
  useEffect(() => {
    if (inline) return

    return () => setPadding(usePaddingState.getInitialState().padding)
  }, [inline, setPadding])

  // One clearance for every fit, so no framing call carries the pin's.
  const fitBounds = useCallback(
    (bounds: LngLatBoundsLike, opts: FitOptions) =>
      fitPadded(bounds, { ...opts, minTop: FIT_MIN_TOP }),
    [fitPadded],
  )

  // The selected ring (`selectedRingLayer`) with room around it, so its edge never meets the map's.
  const frameRing = useCallback(
    (point: MapPoint) =>
      fitBounds(approxBounds([point.longitude, point.latitude], APPROXIMATE_RADIUS_KM) as Bounds, {
        maxZoom: EVENT_ZOOM,
        padding: RING_FIT_PADDING,
      }),
    [fitBounds],
  )

  const controller = useMemo<MapController>(
    () => ({
      hasMap: true,
      frameRegion(region, opts) {
        // The emphasized point belongs to whatever framed the camera last.
        // So framing a region drops the event pin. See the note on `frameSearch`.
        setSelection(null)
        // The outline too: only the place's own page draws it, never a class framed by its place.
        setFocus(opts?.focus === false ? null : focusOf(region))
        const bounds = regionFrame(region)

        // A venue is a point, not an area.
        // So this frames it by flying to its derived center, instead of fitting its zero-area bbox.
        if (region.level === 'venue') {
          setBoundary(undefined)
          if (region.center) flyTo(region.center, VENUE_MAX_ZOOM)
        } else if (bounds) {
          setBoundary(bboxPolygon(bounds))
          // This caps the fit and pads the edges.
          // A single-event or tight-event region cannot zoom past `AREA_MAX_ZOOM`. This cap has no effect on a large region that already fits wider.
          // The padding keeps events clear of the border.
          fitBounds(bounds, { maxZoom: AREA_MAX_ZOOM, padding: REGION_FIT_PADDING })
        } else {
          setBoundary(undefined)
        }
      },
      frameEvent(event, opts) {
        setFocus(null)
        const point = eventPoint(event, places.current)

        if (!point) return

        setSelection(point)
        // This moves the camera only as needed.
        // `atDetailZoom` reads the LIVE map zoom, not the store's moveEnd-lagged value.
        // So a genuine pin click at a detail zoom keeps that zoom.
        // A deep link, a wide-view click, or an off-screen click still eases in.
        const zoom = eventFrameZoom({
          visible: isPointVisible(point.longitude, point.latitude),
          atDetailZoom: (mapbox?.getZoom() ?? 0) >= VENUE_MAX_ZOOM,
          isEntry: opts?.isEntry ?? false,
          eventZoom: EVENT_ZOOM,
        })

        if (zoom == null) return
        // A class with no real place fits its ring, so the whole area it stands for is in view.
        if (point.kind) frameRing(point)
        // This flies in as one smooth arc, through Mapbox's `flyTo`.
        // The zoom happens near the target, not while the event is still crossing the screen.
        else flyTo([point.longitude, point.latitude], zoom)
      },
      highlightEvent(event) {
        setHover(event ? eventPoint(event, places.current) : null)
      },
      framePlace(point) {
        setSelection(point)
        setFocus(null)
        // A place with no venue frames its area, as a class with no real place does.
        if (point.kind) frameRing(point)
        else flyTo([point.longitude, point.latitude], EVENT_ZOOM)
      },
      movePlace(point) {
        setSelection(point)
      },
      frameSearch({ bbox, center }) {
        // **The framing call owns the emphasized point, not a view's unmount.**
        setSelection(null)
        setBoundary(undefined)
        setFocus(null)
        if (bbox) fitBounds(bbox, { maxZoom: VENUE_MAX_ZOOM, padding: REGION_FIT_PADDING })
        else if (center) flyTo(center, EVENT_ZOOM)
        // No bbox and no center means nothing was searched, so the camera stays where the visitor
        // left it. Resetting to the world instead threw the map to zoom 0 on a Search from a
        // region, the camera `SearchView` was at that moment snapshotting to rank results by.
        // Only the root view wants the world, and it asks for it by name through `reset()`.
      },
      restore(camera) {
        setSelection(camera.selection ?? null)
        setBoundary(camera.boundary)
        setFocus(camera.focus ?? null)
        // This flies back to the remembered viewport.
        // So going back reads as smoothly as going in, such as the zoom-out from an event to its region.
        // It never reads as a sudden jump.
        flyTo([camera.longitude, camera.latitude], camera.zoom)
      },
      reset() {
        // Like the two framing calls, this function owns the emphasized point.
        // The root view shows the whole world, and a pin for the class a viewer was just looking at has no place on it.
        // A viewer can reach this by a PUSH to the root, such as a link out of an event.
        // `restore` would have reinstated the pin only for a POP.
        setSelection(null)
        setBoundary(undefined)
        setFocus(null)
        // One world, filling the map at any window size, so no copy shows at the sides.
        // `worldViewCamera` picks a zoom and centre that fill it around our lopsided padding, the
        // padding `moveMap` moves with.
        // Latitude 20 leans north, where most classes are.
        if (!mapbox) return
        moveMap(worldViewCamera(mapSize(mapbox), padding, [0, 20]))
      },
    }),
    [
      mapbox,
      padding,
      moveMap,
      fitBounds,
      isPointVisible,
      flyTo,
      setSelection,
      setHover,
      setBoundary,
      setFocus,
      frameRing,
    ],
  )

  const provided = (
    <MapControllerContext.Provider value={controller}>{children}</MapControllerContext.Provider>
  )

  return inline ? (
    provided
  ) : (
    <WidgetWidthContext.Provider value={isWide}>{provided}</WidgetWidthContext.Provider>
  )
}
