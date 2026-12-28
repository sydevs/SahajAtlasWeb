import type { FeatureCollection, Point } from 'geojson'
import type { GeoJSONSource, Map as MapboxMap } from 'mapbox-gl'
import type { FeedEvent } from '@/types'

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ReactMapGL, {
  GeolocateControl,
  Layer,
  MapMouseEvent,
  Popup,
  Source,
} from 'react-map-gl/mapbox'
import { useShallow } from 'zustand/react/shallow'
import { CalendarDays } from 'lucide-react'

import {
  approximateAreaLayer,
  selectedRingLayer,
  clusterLayer,
  selectedPinLayer,
  pinLayer,
  selectedAreaLayer,
  hoveredPinLayer,
  hoveredAreaLayer,
  boundsLayer,
  onlineAreaLayer,
  INTERACTIVE_LAYER_IDS,
  LAYER_IDS,
  type SymbolLayerProps,
} from './layers'
import { AddClassControl } from './AddClassControl'
import { RegionFocusLayers } from './RegionFocus'
import { MapAction, MapCorner } from './MapCorner'
import { mapWorldview, syncMapLanguage } from './map-language'
import { MAP_STYLES, loadMapLib, resendSources } from './map-lib'
import { markerColors, registerMarkerImages } from './markers'
import { toMapSource } from './map-source'
import { useLocate } from './use-locate'
import { pinPopoverPlacement, type PopoverAnchor } from './pin-popover'

import { useEventDisplay } from '@/hooks/use-event-display'
import { useCameraSettled, useCameraTarget, useViewState, type MapPoint } from '@/config/store'
import { useAtlasNavigate } from '@/hooks/use-atlas-navigate'
import { useEventFilters } from '@/hooks/use-filters'
import { useGeolocateToSearch } from '@/hooks/use-geolocate'
import { useFeed } from '@/hooks/use-feed'
import { useOnlinePlaces } from '@/hooks/use-online-places'
import { useRegionMatcher } from '@/hooks/use-region-matcher'
import { useHasRealPointer } from '@/config/responsive'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { worldMinZoom } from '@/lib/camera'
import { matchesFilters, narrowsFeed, safePath, todayISO } from '@/lib/shape'
import { useLocale } from '@/hooks/use-locale'
import { useTheme } from '@/hooks/use-theme'
import { mapSize, useMapbox } from '@/hooks/use-mapbox'
import { useMeasured } from '@/hooks/use-measured'
import { pointCoordinates } from '@/lib/geo'
import { LOCATE_POSITION_OPTIONS } from '@/lib/geolocation'

/**
 * How long to wait after the style loads before revealing the map even when nothing has framed it.
 * The canvas stays behind a frosted overlay until the camera arrives (`useCameraSettled`), so the
 * boot-time world view never paints on a deep link — but CalendarView deliberately never touches
 * the camera, so a `/calendar` deep link would otherwise hide the map for the whole session.
 */
const REVEAL_TIMEOUT_MS = 1500

const NO_PLACES = new Map()

// Each bubble's class count (`clusterLayer`): a feature can stand for several (`toMapSource`).
const CLUSTER_PROPERTIES = { classes: ['+', ['get', 'count']] }

const DEBUG_BOUNDARY = false
const DEBUG_PADDING = false

// Under the 38px bubble on purpose, so more separate clusters show at once; neighbouring
// bubbles may touch. The owner picked it by eye over 35px and 15px.
const CLUSTER_RADIUS_PX = 25

// This renders a single emphasized point — the committed `selection` or the
// transient card `hover` — as its own GeoJSON source. This way, the sprite
// shows even when the base pin sits inside a cluster. A listing with no point
// of its own (`MapPoint.kind`) is its area marker, glyph kept, at every zoom.
function PointSource({
  id,
  point,
  pin,
  area,
}: {
  id: string
  point: MapPoint
  pin: SymbolLayerProps
  area: SymbolLayerProps
}) {
  const layer = point.kind ? area : pin

  return (
    <Source
      data={{
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [point.longitude, point.latitude] },
            properties: { kind: point.kind ?? null, onVenue: point.onVenue ?? false },
          },
        ],
      }}
      id={id}
      type="geojson"
    >
      {/* Keyed by id: react-map-gl reads a layer's id once, so swapping the props alone would
          leave the last kind's layer drawing. */}
      <Layer key={layer.id} {...layer} />
    </Source>
  )
}

// This is the card shown inside the hover popover: the class name, then its
// timing, with the recurrence (for example, "Every Thursday") stacked above its
// start time. It reads the list card's own `card` view, stacked where the card
// joins with a `·`, so the two never drift apart (#72).
function EventPinCard({ event }: { event: FeedEvent }) {
  const title = event.title
  const { primary, time } = useEventDisplay(event).surfaces.card.when

  if (!title && !primary) return null

  return (
    <div className="flex max-w-60 flex-col gap-0.5 rounded-lg border border-divider bg-background px-3 py-2 text-foreground shadow-md">
      {title && <span className="line-clamp-2 text-sm font-semibold">{title}</span>}
      {primary && (
        <span className="flex items-center gap-1.5 text-xs text-gray-11">
          <CalendarDays className="shrink-0" size={14} />
          <span>
            {primary}
            {time && ` · ${time}`}
          </span>
        </span>
      )}
    </div>
  )
}

// A non-interactive hover popover over one event pin, on devices with a real pointer only. Never
// for a cluster: one recurrence line is meaningless for a cluster of events. Mounted once for the
// one hovered pin, because a hook cannot run per-feature in a loop. `pointer-events: none` (on the
// popup in globals.css) keeps it from stealing hover from the pin beneath and blocking tap-to-open.
function EventPinPopover({
  event,
  longitude,
  latitude,
  anchor,
  offset,
}: {
  event: FeedEvent
  longitude: number
  latitude: number
  anchor: PopoverAnchor
  offset: [number, number]
}) {
  return (
    <Popup
      anchor={anchor}
      className="event-pin-popover"
      closeButton={false}
      closeOnClick={false}
      focusAfterOpen={false}
      latitude={latitude}
      longitude={longitude}
      offset={offset}
    >
      <EventPinCard event={event} />
    </Popup>
  )
}

// Every gesture handler react-map-gl reconciles, off for a still map. ⚠ Not `interactive={false}`:
// that is construction-only, and `reuseMaps` hands this instance on to the expanded map.
const STILL = {
  boxZoom: false,
  doubleClickZoom: false,
  dragPan: false,
  dragRotate: false,
  keyboard: false,
  scrollZoom: false,
  touchPitch: false,
  touchZoomRotate: false,
} as const

/**
 * Leave the wheel and one-finger drags to the page, or take them back. ⚠ Mapbox's own setter only
 * flips a flag, and its "Use ⌘ + scroll to zoom" notices are built when the wheel and drag handlers
 * are switched on: flipped alone, the next Ctrl + wheel throws on the missing notice. So each
 * handler that is on goes off and on around it; one a still map has off stays off.
 */
function setCooperative(map: MapboxMap, on: boolean) {
  if (Boolean(map.getCooperativeGestures()) === on) return
  const live = [map.scrollZoom, map.dragPan].filter((handler) => handler.isEnabled())

  live.forEach((handler) => handler.disable())
  map.setCooperativeGestures(on)
  live.forEach((handler) => handler.enable())
}

// Stable, so the measurement re-observes nothing on a render (`useMeasured`).
const containerSize = (element: HTMLElement) => `${element.clientWidth}x${element.clientHeight}`

export type MapboxProps = {
  /** What sits in the map's top-right corner, above the credits. */
  controls?: ReactNode
  /** The map's one action, bottom left. */
  action?: ReactNode
  /** Leaves the wheel to the page, zooming only on Ctrl/⌘ + wheel. */
  cooperative?: boolean
  /** Adds the "Add a class" button (#147). */
  addClass?: boolean
  /** Makes the map a still picture whose every tap calls this, with no tab stop of its own. */
  onTap?: () => void
}

/**
 * The atlas map: clustered class points, selection, camera and the corner controls, on Mapbox GL.
 * The inline map sets `onTap` (its Expand), `cooperative` (the page keeps the wheel) and leaves
 * `addClass` out, since its way in is the list's row; the full map's `controls` are its language
 * button and "Close map", while the inline map's corner holds the credits alone. Needs a Mapbox
 * token and the live class feed. Use `PinMap` for a map that places one pin, and `MapMarker` to
 * draw a marker outside a map.
 */
export function Mapbox({
  onTap,
  cooperative = false,
  controls,
  action,
  addClass,
}: MapboxProps = {}) {
  let navigate = useAtlasNavigate()
  const { mapbox, padding, moveMap } = useMapbox()
  // ⚠ Not `zoom`, `latitude` or `longitude`: the map is uncontrolled, so nothing here draws from
  // them, and selecting them re-renders every source and layer each time the camera stops.
  const { setViewState, selection, hover, boundary } = useViewState(
    useShallow((s) => ({
      selection: s.selection,
      hover: s.hover,
      boundary: s.boundary,
      setViewState: s.setViewState,
    })),
  )
  const { locale, languageCode } = useLocale()
  const { theme } = useTheme()

  // The labels follow the widget's locale through a switch, not only at construction.
  useEffect(() => {
    syncMapLanguage(mapbox, locale)
  }, [mapbox, locale])

  // ⚠ mapbox-gl 3.35 resizes its canvas on a WINDOW resize only. The inline map's box changes size
  // without one (the heading, the toolbar and a class's aside settle the square's cap after the
  // map is built), which left the canvas at its first size: short of the box, or past its rounded
  // corner. So the container's own size drives it.
  const boxSize = useMeasured(mapbox?.getContainer() ?? null, containerSize, '')

  useEffect(() => {
    // ⚠ Outside the observer's own callback: resizing the canvas inside it risks the browser's
    // ResizeObserver loop error.
    mapbox?.resize()
  }, [mapbox, boxSize])

  // These are the active filters (stable identity — this is the hot render
  // path). They apply to the feed below, so the pins and cluster counts
  // match the list.
  const filters = useEventFilters()
  // This is the region cut (self plus descendants), resolved from the
  // cache-once region tree. It stays undefined unless a region is selected,
  // so pan and zoom never rebuild it.
  const matchesRegion = useRegionMatcher(filters.region)

  const { data } = useFeed()
  // Where each online class stands, off the feed above and the tree `useRegionMatcher` reads.
  const places = useOnlinePlaces()

  // The map's control answers the place search's "Find my location" while it is mounted
  // (`use-locate.ts`). A fix that arrives after its request gave up opens the results centered on
  // the visitor, rather than just moving the camera. The feed is passed in because it is already
  // available here, and the hook frames around the nearest classes in it.
  const geolocateToSearch = useGeolocateToSearch(data)
  const locate = useLocate(geolocateToSearch)

  // ⚠ Each result is memoised because react-map-gl's `Layer` force-renders on every `styledata`
  // event, so a factory called in the JSX below would rebuild a ramp per tile batch
  // (`docs/rules/mapbox.md`). Pins, bubbles and the count take the light-mode palette in both
  // modes (`MARKER_MODE`), so a light/dark switch repaints only the pin edge and the debug bounds.
  const palette = useBrandPalette()
  const colors = useMemo(() => markerColors(palette), [palette])
  const clusters = useMemo(() => clusterLayer(palette), [palette])
  const bounds = useMemo(() => boundsLayer(palette, theme), [palette, theme])
  const selectedRing = useMemo(() => selectedRingLayer(palette), [palette])

  // This supplies the app's own pin and cluster images. `markers.ts` owns
  // the why, the theme-switch handling, and the in-place repaint. There is
  // one subscription per map instance and set of colors.
  useEffect(() => {
    if (mapbox) return registerMarkerImages(mapbox, colors, theme)
  }, [mapbox, colors, theme])

  // Holds the canvas until the camera has arrived, so a deep link never paints the boot-time world
  // view before jumping off it; `MapCurtain` draws the frost over the top. It fades rather than
  // toggling `visibility`, so the arrival reads as the map resolving, not a panel being swapped.
  const settled = useCameraSettled((s) => s.settled)
  const reveal = useCameraSettled((s) => s.markSettled)
  const canvasStyle = useMemo(
    () => ({
      width: '100%',
      height: '100%',
      // ⚠ **The canvas stays VISIBLE while the camera is still arriving.** `MapCurtain` blurs it
      // rather than hiding it: `backdrop-filter` filters what is BEHIND the element, so an
      // `opacity: 0` here left nothing to blur and painted the tint onto the page's own white.
      // Not interactive, though — the curtain is `pointer-events-none`, so a click would reach a pin.
      pointerEvents: settled ? undefined : ('none' as const),
    }),
    [settled],
  )

  // This is armed on style load and cleared on unmount, so a map torn down
  // inside the timeout cannot mark a camera that no longer exists as arrived.
  const armReveal = useCallback(() => {
    revealTimer.current = window.setTimeout(reveal, REVEAL_TIMEOUT_MS)
  }, [reveal])
  const revealTimer = useRef<number>(undefined)

  // The flag describes THIS map instance, so it dies with the instance. The
  // inline embed swaps its own map for the expanded one and back. A stale
  // `true` would then meet the next map at the world view, with neither the
  // curtain nor the arrival jump. See `forgetSettled`.
  useEffect(
    () => () => {
      window.clearTimeout(revealTimer.current)
      useCameraSettled.getState().forgetSettled()
    },
    [],
  )

  // This is the individual event pin (`pin` layer) currently under
  // the pointer, for the timing popover — never a cluster. It clears when
  // the pointer moves to empty map or leaves the canvas. This is local
  // state, not zustand: it is purely a map-view detail.
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  // Zooming out stops where one world fills the map's width. The map keeps Mapbox's world copies,
  // so it still pans across the Pacific, and this stops a wide screen from showing the world two
  // or three times over.
  const [minZoom, setMinZoom] = useState(0)
  // A touch device gets no hover at all, so one tap opens the class. iOS sends a fake mouse move
  // before a tap, and when that reveals content Safari treats the tap as a hover and doesn't click.
  const hasRealPointer = useHasRealPointer()
  const still = onTap !== undefined

  // On the canvas itself, which the reused instance carries from one map to the next.
  useEffect(() => {
    if (!mapbox) return
    const canvas = mapbox.getCanvas()

    canvas.style.cursor = still ? 'zoom-in' : ''
    canvas.tabIndex = still ? -1 : 0
  }, [mapbox, still])

  // ⚠ Not the `cooperativeGestures` prop: react-map-gl reads it only at construction, so it would
  // follow the reused instance into the expanded map.
  useEffect(() => {
    if (mapbox) setCooperative(mapbox.getMap(), cooperative)
  }, [mapbox, cooperative])

  // Filters the feed before it reaches the clustering source, so cluster counts reflect the
  // filters — a layer-level `filter` would leave stale counts. Recomputed only when the feed or
  // the filters change, so the Mapbox source identity stays stable across camera moves.
  const shown = useMemo(() => {
    if (!data) return undefined

    const today = todayISO()

    return narrowsFeed(filters)
      ? data.features.filter((f) => matchesFilters(f.properties, filters, today, matchesRegion))
      : data.features
  }, [data, filters, matchesRegion])
  const filtered = useMemo(() => shown && toMapSource(shown, places ?? NO_PLACES), [shown, places])
  // The selected ring, in a source of its own drawn before the pins', so it lies under every pin
  // and bubble. Always mounted: a layer added later would draw over them.
  const ring = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: selection?.kind
        ? [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [selection.longitude, selection.latitude] },
              // What the ring's radius divides by (`selectedRingLayer`).
              properties: { cosLat: Math.cos((selection.latitude * Math.PI) / 180) },
            },
          ]
        : [],
    }),
    [selection],
  )

  // Re-joins the hovered pin's id to the FULL feed event, since the map source is trimmed to id
  // plus webPath, from the same `['geojson', locale]` cache the pins come from. Only events with a
  // Point geometry are pinnable, so a geometry-less (online) event can never be hovered here.
  const hovered = useMemo(() => {
    if (hoveredId == null || !data) return undefined

    const feature = data.features.find((f) => f.properties.id === hoveredId)
    const coordinates = feature && pointCoordinates(feature.geometry)

    if (!feature || !coordinates) return undefined

    const [longitude, latitude] = coordinates
    const placement = pinPopoverPlacement(
      mapbox?.project([longitude, latitude]) ?? { x: 0, y: 0 },
      mapSize(mapbox),
      {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        ...mapbox?.getPadding(),
      },
    )

    return { event: feature.properties, longitude, latitude, ...placement }
  }, [hoveredId, data, mapbox])

  const selectFeature = useCallback(
    (evt: MapMouseEvent) => {
      if (!evt.features || !evt.features.length || !mapbox) return
      const feature = evt.features[0]

      // This dismisses the transient hover popover on any pin or cluster
      // click — a desktop click-through, or tap-to-open on touch — so it
      // cannot linger over the pin.
      setHoveredId(null)

      if (feature.layer?.id === LAYER_IDS.cluster) {
        const source = mapbox.getSource('events') as GeoJSONSource

        source.getClusterExpansionZoom(feature.properties?.cluster_id, (err, zoom) => {
          if (err || !mapbox) return console.error(err)

          moveMap({
            center: pointCoordinates(feature.geometry),
            zoom: (zoom || mapbox.getZoom()) + 1,
          })
        })
      } else {
        const path = safePath(feature.properties?.webPath)

        // Every other feature stands for one class, or an online place holding several, whose id
        // is only its first class's: that one opens its list or nothing.
        if (path) navigate(path)
        else if (!(feature.properties?.count > 1)) navigate(`/${feature.properties?.id}`)
      }
    },
    [navigate, mapbox, moveMap],
  )

  const hoverOnFeature = useCallback(
    (evt: MapMouseEvent) => {
      if (!mapbox) return

      const feature = evt.features?.[0]

      // This shows a clickable cursor over any interactive feature (a pin OR
      // a cluster).
      mapbox.getCanvas().style.cursor = feature ? 'pointer' : ''

      // The hovered INDIVIDUAL pin for the timing popover — never a cluster, since one recurrence
      // line is meaningless for a cluster of events, and never an online marker, which the feed
      // gives no point to anchor one to. React skips a re-render when the id is unchanged
      // (Object.is), so this stays a no-op while the pointer sits on one pin.
      const pinId =
        feature &&
        feature.layer?.id !== LAYER_IDS.cluster &&
        feature.layer?.id !== LAYER_IDS.onlineArea
          ? Number(feature.properties?.id)
          : NaN

      setHoveredId(Number.isFinite(pinId) ? pinId : null)
    },
    [mapbox],
  )

  // Map padding — keeping the drawer's footprint out of the camera — is
  // owned by the MapController now. It is set from the known drawer width
  // per breakpoint, not by measuring the panel in the DOM or listening for
  // a window scroll or resize. See hooks/use-map-controller.tsx.

  return (
    <>
      <ReactMapGL
        reuseMaps
        attributionControl={false}
        // Symbols — pins, clusters, the selection and hover highlights —
        // appear instantly instead of Mapbox's default ~300ms icon fade-in.
        // The card-hover highlight must track the pointer immediately.
        // `fadeDuration` is a global map option, with no per-layer control, so
        // this also removes the fade on the base pins and clusters and on the
        // selection pin.
        fadeDuration={0}
        id="mapbox"
        interactiveLayerIds={INTERACTIVE_LAYER_IDS}
        // The first language only: react-map-gl never updates `language` after construction, so
        // `syncMapLanguage` keeps it current from then on.
        language={locale}
        logoPosition="bottom-right"
        mapLib={loadMapLib()}
        mapStyle={MAP_STYLES[theme]}
        mapboxAccessToken={import.meta.env.VITE_MAPBOX_ACCESSTOKEN}
        minZoom={minZoom}
        style={canvasStyle}
        worldview={mapWorldview(languageCode)}
        {...(still ? STILL : {})}
        onClick={still ? onTap : selectFeature}
        // This is the backstop on the reveal. A route that never frames the
        // camera — CalendarView is the one that deliberately does not — must
        // not leave the map hidden for the whole session.
        onLoad={(event) => {
          armReveal()
          resendSources(event.target)
          setMinZoom(worldMinZoom(event.target.getContainer().clientWidth))
        }}
        onMouseMove={hasRealPointer && !still ? hoverOnFeature : undefined}
        // This dismisses the timing popover when the pointer leaves the
        // canvas. `mouseout` (react-map-gl `onMouseOut`) is the canvas-exit
        // event. `hoverOnFeature` above handles moving between pins or onto
        // empty map.
        onMouseOut={() => setHoveredId(null)}
        // This is DELIBERATELY UNCONTROLLED — no `viewState`, and no
        // `initialViewState` either.
        //
        // The camera is driven imperatively through `useMapbox` — the
        // MapController seam owns every move. `onMoveEnd` mirrors the result
        // back into the store, which is what `rememberCamera` and the search
        // ranking read. A controlled `viewState` would put React in the
        // middle of every frame of a fly.
        //
        // So nothing seeds the initial camera, and the map boots at [0, 0]
        // zoom 0. That is why the session's first framing jumps rather than
        // flies (`use-mapbox.ts`), and why the canvas stays held until it
        // does. Seeding it instead would mean resolving a center before the
        // map may mount, only to save one frame nobody ever sees.
        onMoveEnd={(evt) => {
          setViewState(evt.viewState)
          useCameraTarget.setState({ target: null })
        }}
        onResize={(event) => setMinZoom(worldMinZoom(event.target.getContainer().clientWidth))}
      >
        {DEBUG_PADDING && (
          <div
            className="pointer-events-none absolute border-4 border-dashed border-danger-9"
            style={padding}
          />
        )}
        <RegionFocusLayers worldview={mapWorldview(languageCode)} />
        <Source data={ring} id="selection-ring" type="geojson">
          <Layer {...selectedRing} />
        </Source>
        {filtered && (
          <Source
            cluster={true}
            clusterMaxZoom={14}
            clusterProperties={CLUSTER_PROPERTIES}
            clusterRadius={CLUSTER_RADIUS_PX}
            data={filtered}
            id="events"
            type="geojson"
          >
            <Layer {...clusters} />
            <Layer {...pinLayer} />
            <Layer {...approximateAreaLayer} />
            <Layer {...onlineAreaLayer} />
          </Source>
        )}
        {DEBUG_BOUNDARY && boundary && (
          <Source data={boundary} id="bounds" type="geojson">
            <Layer {...bounds} />
          </Source>
        )}
        {selection && (
          <PointSource
            area={selectedAreaLayer}
            id="selection"
            pin={selectedPinLayer}
            point={selection}
          />
        )}
        {hover && (
          <PointSource area={hoveredAreaLayer} id="hover" pin={hoveredPinLayer} point={hover} />
        )}
        {hovered && (
          <EventPinPopover
            anchor={hovered.anchor}
            event={hovered.event}
            latitude={hovered.latitude}
            longitude={hovered.longitude}
            offset={hovered.offset}
          />
        )}
        {/* `followUserLocation={false}` stops Mapbox moving the camera itself: `_updateCamera` fits
            the accuracy circle at zoom 15 and fires BEFORE the `geolocate` event, racing our own
            framing. It gates that call alone, so the blue dot, accuracy circle and permission flow
            stay. ⚠ Mapbox's .d.ts claims it still recenters; the source and the control say not. */}
        <GeolocateControl
          ref={locate.geolocateRef}
          followUserLocation={false}
          positionOptions={LOCATE_POSITION_OPTIONS}
          showButton={false}
          onError={locate.onError}
          onGeolocate={locate.onGeolocate}
        />
        {/* Carries the attribution `attributionControl` above declines, in the top right, the
            one corner no drawer covers. Why that corner, and why the wordmark sits apart in the
            bottom right: `docs/rules/mapbox.md`, "The wordmark and the attribution" (#330). */}
        <MapCorner>{controls}</MapCorner>
        {action && <MapAction>{action}</MapAction>}
        {addClass && <AddClassControl />}
      </ReactMapGL>
    </>
  )
}
