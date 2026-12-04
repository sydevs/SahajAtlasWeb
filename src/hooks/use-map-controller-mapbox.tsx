import type { EventSlim } from '@/types'
import type { OnlinePlace } from '@/lib/shape'
import type { MapController } from './use-map-controller'

import { type ReactNode, useCallback, useEffect, useMemo, useRef } from 'react'
import { bboxPolygon } from '@turf/bbox-polygon'

import { MapControllerContext } from './use-map-controller'

import { useMapbox, usePaddingState } from '@/hooks/use-mapbox'
import { useOnlinePlaces } from '@/hooks/use-online-places'
import { type MapPoint, useSheetCover, useViewState } from '@/config/store'
import { VAGUE_RADIUS_KM } from '@/components/organisms/Mapbox/layers'
import { approxBounds } from '@/lib/geo'
import { MIN_MAP_STRIP_PX, SHEET_OPEN_PX, WidgetWidthContext, useIsWide } from '@/config/responsive'
import { eventFrameZoom, hasMapPoint, worldViewCamera } from '@/lib/camera'
import { hasApproximatePlace, isOnline } from '@/lib/shape'
import { frameElement } from '@/lib/overlay'
import {
  shapeFrame,
  shapeOf,
  useRegionFocusOptions,
  useRegionShapes,
} from '@/hooks/use-region-focus'

// These are the fixed left-drawer footprint and the mobile sheet's open height.
// The code feeds them to map padding directly, so the camera and controls stay unoccluded.
// This never DOM-measures the panel. The bottom sheet's own height is the one exception, which
// `DrawerStack` resolves from its active snap and hands over (`useSheetCover`).
//
// **`DRAWER_W_PX` is one half of a pair. See the other half before you change it.**
// The drawer's actual width comes from a `384px` fallback baked into its Tailwind classes.
// That fallback is `w-[var(--sy-drawer-w,384px)]`, in `components/atoms/Drawer/Drawer.tsx`.
// A class string cannot read a value from this file, because the Tailwind JIT scanner needs a literal.
// So you must keep the two values in step by hand.
// Moving only one value throws no error.
// The map's camera padding then stops matching the panel that occludes it, and the framing goes quietly wrong by the difference.
//
// `use-map-controller.test.ts` scans those files. It fails if any fallback stops matching this constant.
// That test exists because comments alone did not hold.
// The first version of this pairing named two files and missed two of the five literals.
//
// ⚠ The pair is in px, never rem: a host page that restyles its root font size (`html { font-size: 62.5% }`) shrank a `22rem` panel to 220px while this padding still reserved 352 (#238).
// One thing can still desync it without touching either literal: a host that overrides the `--sy-drawer-w` custom property. Nothing in this repo sets it today, so the fallback always wins.
// Reading the resolved variable at runtime would cover that case.
// This code rejects that approach, because it would put a DOM read in the map's hot path, to serve an override that is not a supported feature yet.
// If a host is ever invited to set that variable, this is the constant that must start resolving it.
const DRAWER_W_PX = 384
// The phone sheet's open height is only a fallback (`SHEET_OPEN_PX`): the stack publishes what
// the sheet actually covers. Padding for the peek alone centred a framed place on map the open
// sheet hides, and on /fr/paris the classes listed first sat under it.
const MAP_MARGIN = 20

// These constants keep zoom consistent.
// An event frames at `EVENT_ZOOM`.
// A venue frames no closer than `VENUE_MAX_ZOOM`, 2 levels wider.
// So clicking an event from its region is always a zoom-in, never a jarring zoom-out.
// A city, region or country fits no closer than `AREA_MAX_ZOOM`, so a city whose classes all
// meet a few streets apart still shows the whole city, and Back from a class visibly zooms out.
// `REGION_FIT_PADDING` keeps edge events off the map border.
const EVENT_ZOOM = 15
const VENUE_MAX_ZOOM = 13
const AREA_MAX_ZOOM = 11.5
const REGION_FIT_PADDING = 48
// Room past a selected ring's edge, on top of the panel's own padding.
const RING_FIT_PADDING = 16

type Bounds = [number, number, number, number]

type PointedEvent = Pick<EventSlim, 'id' | 'address' | 'eventType' | 'inactive' | 'schedule'>

// This is the map point an event emphasizes. `frameEvent` and `highlightEvent` share it, so both
// derive the point identically: `frameEvent` commits it to `selection` and moves the camera,
// `highlightEvent` only sets `hover`. It returns null when there is nothing to frame or highlight.
//
// An online class stands at its place (`onlinePlaces`), whatever address it may still carry: the
// map draws it there, so its selection must be there too. A class with a venue stands at its
// stored point, and `hasMapPoint` is the one test for whether that is there — `useFrameEventOnTop`
// reads the same verdict, and a second test here could disagree with it.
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
    ? { latitude, longitude, kind: 'inactive' }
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
  const { mapbox, padding, moveMap, fitBounds, isPointVisible, flyTo } = useMapbox()
  const setPadding = usePaddingState((s) => s.setPadding)
  const setSelection = useViewState((s) => s.setSelection)
  const setHover = useViewState((s) => s.setHover)
  const setBoundary = useViewState((s) => s.setBoundary)
  const sheetCover = useSheetCover((s) => s.bottom)
  // This is the box the map actually occupies.
  // It is the frame when the expanded dialog has taken the containing block. See issue #169.
  // Otherwise it is the viewport, which is what this value computed before frames existed.
  //
  // **This must be the same box `DrawerStack` measures.** This value pads the camera around the panel that box decides.
  // A viewport read agrees with it only by luck of a shared crossing, and a frame breaks that agreement.
  //
  // So this provider is the one that measures it on a map, and provides the answer as `WidgetWidthContext` to the map and to `DrawerStack`, which reads it rather than measuring again.
  // The expanded dialog publishes the frame in the layout phase, so the first render already measures it.
  // Inline it provides nothing: the inline column is the box there, and `DrawerStack` measures it.
  const isWide = useIsWide(frameElement())
  // A ref, not a dependency: the controller's identity is what every view's framing effect keys
  // on, so the places arriving must not re-frame them. `useFrameEventOnTop` keys on its own place.
  const places = useRef<ReadonlyMap<number, OnlinePlace> | null | undefined>(undefined)

  places.current = useOnlinePlaces()
  // The region-focus prototype's "frame by shape": a country or state fits its own shape, not
  // just its classes. Loaded shapes change the controller, so every view re-frames once they land.
  const byShape = useRegionFocusOptions((s) => s.frame === 'shape')
  const shapes = useRegionShapes(byShape)

  // Keep the drawer's known footprint out of the usable camera area.
  useEffect(() => {
    if (inline) return

    const boxHeight = frameElement()?.clientHeight ?? window.innerHeight
    const sheet = Math.max(0, Math.min(sheetCover ?? SHEET_OPEN_PX, boxHeight - MIN_MAP_STRIP_PX))

    setPadding({
      left: MAP_MARGIN + (isWide ? DRAWER_W_PX : 0),
      right: MAP_MARGIN,
      top: MAP_MARGIN,
      bottom: MAP_MARGIN + (isWide ? 0 : sheet),
    })
  }, [inline, isWide, sheetCover, setPadding])

  // Its own effect, so the default comes back when the drawer padding stops and at no other time.
  // Sharing the effect above restored it on every `isWide` and `sheetCover` change — twice per
  // sheet drag.
  useEffect(() => {
    if (inline) return

    return () => setPadding(usePaddingState.getInitialState().padding)
  }, [inline, setPadding])

  // The selected ring (`selectedRingLayer`) with room around it, so its edge never meets the map's.
  const frameRing = useCallback(
    (point: MapPoint) =>
      fitBounds(approxBounds([point.longitude, point.latitude], VAGUE_RADIUS_KM) as Bounds, {
        maxZoom: EVENT_ZOOM,
        padding: RING_FIT_PADDING,
      }),
    [fitBounds],
  )

  const controller = useMemo<MapController>(
    () => ({
      hasMap: true,
      frameRegion(region) {
        // The emphasized point belongs to whatever framed the camera last.
        // So framing a region drops the event pin. See the note on `frameSearch`.
        setSelection(null)
        // A venue is a point, not an area.
        // So this frames it by flying to its derived center, instead of fitting its zero-area bbox.
        if (region.level === 'venue') {
          setBoundary(undefined)
          if (region.center) flyTo(region.center, VENUE_MAX_ZOOM)

          return
        }
        const shape =
          shapes && (region.level === 'country' || region.level === 'region')
            ? shapeOf(shapes, {
                countryCode: (region.countryCode ?? region.path.split('/')[1] ?? '').toUpperCase(),
                level: region.level,
                name: region.name,
              })
            : undefined
        const bounds = shape ? shapeFrame(shape, region.bounds) : region.bounds

        if (bounds) {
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
        // A place with no venue frames its area, as a class with no real place does.
        if (point.kind) frameRing(point)
        else flyTo([point.longitude, point.latitude], EVENT_ZOOM)
      },
      frameSearch({ bbox, center }) {
        // **The framing call owns the emphasized point, not a view's unmount.**
        // `EventView` used to clear the point from an effect cleanup instead.
        // That cleanup runs 150ms AFTER the incoming view has already framed.
        // So on a back navigation, it wiped the selection and boundary that `restore` had just reinstated.
        // Its dependency was the controller's identity.
        // So a resize while an event was open cleared the pin, with no navigation at all.
        setSelection(null)
        setBoundary(undefined)
        if (bbox) fitBounds(bbox, { maxZoom: VENUE_MAX_ZOOM, padding: REGION_FIT_PADDING })
        else if (center) flyTo(center, EVENT_ZOOM)
        // No bbox and no center means nothing was searched.
        // So there is nothing to frame, and the camera stays where the visitor left it.
        // This code used to reset the camera to the world view instead.
        // That reset threw the map to zoom 0 when a visitor pressed Search from a region.
        // `SearchView` was, at that same moment, snapshotting that camera to rank results by.
        // Framing the world is something only the root view wants. It asks for that framing by name, through `reset()`.
      },
      restore(camera) {
        setSelection(camera.selection ?? null)
        setBoundary(camera.boundary)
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
        // One world, filling the map at any window size, so no copy shows at the sides.
        // `worldViewCamera` picks a zoom and centre that fill it around our lopsided padding, the
        // padding `moveMap` moves with.
        // Latitude 20 leans north, where most classes are.
        const container = mapbox?.getContainer()

        if (!container) return
        moveMap(
          worldViewCamera(
            { width: container.clientWidth, height: container.clientHeight },
            padding,
            [0, 20],
          ),
        )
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
      frameRing,
      shapes,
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
