import type { FeatureCollection, Point } from 'geojson'
import type { GeoJSONSource } from 'mapbox-gl'
import type { MapMouseEvent, MapRef } from 'react-map-gl/mapbox'

import { useEffect, useMemo, useRef, useState } from 'react'
import ReactMapGL, { AttributionControl, Layer, Source } from 'react-map-gl/mapbox'

import { type Centre, type City } from './data'

import {
  LAYER_IDS,
  clusterLayer,
  focusLayers,
  pinLayer,
  selectedPinLayer,
} from '@/components/organisms/Mapbox/layers'
import { MAP_STYLES, loadMapLib } from '@/components/organisms/Mapbox/map-lib'
import { markerColors, registerMarkerImages } from '@/components/organisms/Mapbox/markers'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { useTheme } from '@/hooks/use-theme'
import { outsideOf, regionFrame } from '@/lib/region-shape'
import { regionShape } from '@/mocks/region-shapes'

export type MapFocus =
  | { kind: 'all' }
  | { kind: 'city'; city: City; centres: readonly Centre[] }
  | { kind: 'centre'; centre: Centre }

const SHAPE = regionShape('IN', 'region', 'Karnataka')

if (!SHAPE) throw new Error('region-shapes.json has no Karnataka')

// The whole state, as a country page frames its shape: the change this proposal makes. Today a
// region page frames its classes, which in Karnataka are mostly in the south.
const KARNATAKA = regionFrame({ level: 'country', bounds: null, shape: SHAPE })!
const MASK = outsideOf(SHAPE)
const OWN = { type: 'Feature' as const, properties: {}, geometry: SHAPE }
const EDGE_PX = 12
const CITY_MARGIN_DEG = 0.04
const CENTRE_ZOOM = 14
// The atlas map's own clustering (`Map.tsx`), so the bubbles merge as they do there.
const CLUSTER_RADIUS_PX = 25
const CLUSTER_PROPERTIES = { classes: ['+', ['get', 'count']] }
const INTERACTIVE = [LAYER_IDS.cluster, LAYER_IDS.pin]

const toPoints = (centres: readonly Centre[]): FeatureCollection<Point> => ({
  type: 'FeatureCollection',
  features: centres.map((centre) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [centre.longitude, centre.latitude] },
    properties: { id: centre.id, count: 1 },
  })),
})

const boundsOf = (centres: readonly Centre[]): [number, number, number, number] => {
  const lngs = centres.map((centre) => centre.longitude)
  const lats = centres.map((centre) => centre.latitude)

  return [
    Math.min(...lngs) - CITY_MARGIN_DEG,
    Math.min(...lats) - CITY_MARGIN_DEG,
    Math.max(...lngs) + CITY_MARGIN_DEG,
    Math.max(...lats) + CITY_MARGIN_DEG,
  ]
}

/**
 * The proposal's map: the whole of Karnataka outlined and the rest faded, the centres in the atlas
 * map's own cluster bubbles and pins, and the camera following what the visitor picked. A bubble
 * zooms in; a pin picks its centre.
 */
export function KarnatakaMap({
  centres,
  focus,
  onPickCentre,
}: {
  centres: readonly Centre[]
  focus: MapFocus
  onPickCentre: (centre: Centre) => void
}) {
  const { theme } = useTheme()
  const palette = useBrandPalette()
  const ref = useRef<MapRef>(null)
  const [loaded, setLoaded] = useState(false)
  const colors = useMemo(() => markerColors(palette), [palette])
  const clusters = useMemo(() => clusterLayer(palette), [palette])
  const focusLayer = useMemo(
    () => focusLayers(palette, theme, 'IN', { countryCode: null, shape: true }).region,
    [palette, theme],
  )
  const points = useMemo(() => toPoints(centres), [centres])
  const selected = useMemo(() => toPoints(focus.kind === 'centre' ? [focus.centre] : []), [focus])

  useEffect(() => {
    if (loaded && ref.current) return registerMarkerImages(ref.current, colors, theme)
  }, [loaded, colors, theme])

  useEffect(() => {
    const map = ref.current

    if (!loaded || !map) return
    if (focus.kind === 'centre') {
      map.flyTo({
        center: [focus.centre.longitude, focus.centre.latitude],
        zoom: CENTRE_ZOOM,
        duration: 900,
      })
    } else {
      const bounds = focus.kind === 'city' ? boundsOf(focus.centres) : KARNATAKA

      map.fitBounds(bounds, { padding: EDGE_PX * 2, duration: 900, maxZoom: CENTRE_ZOOM })
    }
  }, [loaded, focus])

  const onClick = (event: MapMouseEvent) => {
    const feature = event.features?.[0]
    const map = ref.current

    if (!feature || !map || feature.geometry.type !== 'Point') return
    if (feature.layer?.id === LAYER_IDS.cluster) {
      const source = map.getSource<GeoJSONSource>('events')
      const [lng, lat] = feature.geometry.coordinates

      source?.getClusterExpansionZoom(feature.properties?.cluster_id, (error, zoom) => {
        if (!error && zoom != null) map.easeTo({ center: [lng, lat], zoom: zoom + 0.5 })
      })

      return
    }

    const centre = centres.find(({ id }) => id === feature.properties?.id)

    if (centre) onPickCentre(centre)
  }

  return (
    <ReactMapGL
      ref={ref}
      // The page scrolls under a finger and the wheel: the map takes two fingers, or Ctrl/⌘ + wheel.
      cooperativeGestures
      attributionControl={false}
      initialViewState={{ bounds: KARNATAKA, fitBoundsOptions: { padding: EDGE_PX } }}
      interactiveLayerIds={INTERACTIVE}
      // Mapbox's corners as the atlas map has them: "Expand map" holds the bottom-left one.
      logoPosition="bottom-right"
      mapLib={loadMapLib()}
      mapStyle={MAP_STYLES[theme]}
      mapboxAccessToken={import.meta.env.VITE_MAPBOX_ACCESSTOKEN}
      style={{ width: '100%', height: '100%' }}
      onClick={onClick}
      onLoad={() => setLoaded(true)}
    >
      <AttributionControl compact position="top-right" />
      <Source data={MASK} id="focus-mask" type="geojson">
        <Layer {...focusLayer.wash} />
      </Source>
      <Source data={OWN} id="focus-shape" type="geojson">
        {focusLayer.outline.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </Source>
      <Source
        cluster
        clusterProperties={CLUSTER_PROPERTIES}
        clusterRadius={CLUSTER_RADIUS_PX}
        data={points}
        id="events"
        type="geojson"
      >
        <Layer {...clusters} />
        <Layer {...pinLayer} />
      </Source>
      <Source data={selected} id="selection" type="geojson">
        <Layer {...selectedPinLayer} />
      </Source>
    </ReactMapGL>
  )
}
