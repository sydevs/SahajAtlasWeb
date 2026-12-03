import type { CircleLayerSpecification, ExpressionSpecification } from 'mapbox-gl'
import type { LayerProps } from 'react-map-gl/mapbox'

import {
  AREA_MARKER_IDS,
  MARKER_IDS,
  markerColors,
  PIN_SIZE,
  SELECTED_AREA_MARKER_IDS,
} from './markers'

import {
  buildScale,
  readableOn,
  scaleHex,
  seedOrDefault,
  SOLID_STEP,
  type PaletteRoles,
  type ThemeMode,
} from '@/config/theme/palette'
import { ringRadiusPx } from '@/lib/camera'

type Props = {
  id: string
} & LayerProps

/**
 * A symbol layer: what the selection and hover highlights are. `PointSource` bounds them by zoom,
 * and `LayerProps` alone also admits a `slot` layer, which takes no zoom range.
 */
export type SymbolLayerProps = Extract<LayerProps, { type: 'symbol' }>

/**
 * Every layer id, in one place.
 *
 * Two of the layers below are factories now, so `Map.tsx` cannot read an id
 * off a layer object without building one. These ids are also a contract with
 * anything that inspects the map — a click handler matches on them, and
 * `INTERACTIVE_LAYER_IDS` lists them — so they stay stable while the paints
 * follow the palette.
 */
export const LAYER_IDS = {
  cluster: 'clusters',
  unclusteredPoint: 'unclustered-point',
  selectedPoint: 'selected-point',
  selectedArea: 'selected-area',
  hoveredPoint: 'hovered-point',
  hoveredArea: 'hovered-area',
  vagueArea: 'vague-area',
  bounds: 'selected-bounds',
  onlineArea: 'online-area',
  selectedRing: 'selected-ring',
} as const

// The layers that answer clicks and hover, as one stable array: `<ReactMapGL>`
// takes this by identity, and a fresh literal per render would reflow the map.
// The hover highlights are deliberately absent — they stay purely visual.
export const INTERACTIVE_LAYER_IDS = [
  LAYER_IDS.cluster,
  LAYER_IDS.unclusteredPoint,
  LAYER_IDS.vagueArea,
  LAYER_IDS.onlineArea,
]

/**
 * The cluster bubble and its count.
 *
 * A factory, because the count's color follows the bubble's fill: black or
 * white, whichever reads better on the disc `markerColors` paints. Memoise the
 * result — `docs/rules/mapbox.md` forbids a fresh paint object per render.
 */
export const clusterLayer = (palette: PaletteRoles): Props => ({
  id: LAYER_IDS.cluster,
  type: 'symbol',
  source: 'events',
  filter: ['has', 'point_count'],
  layout: {
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'icon-image': MARKER_IDS.cluster,
    'text-field': '{point_count_abbreviated}',
    'text-font': ['DIN Offc Pro Bold', 'Arial Unicode MS Bold'],
    'text-size': 12,
  },
  paint: {
    'text-color': readableOn(markerColors(palette)[MARKER_IDS.cluster].fill),
  },
})

// No `icon-size`: the pin art is rasterised at the size it shows (`markers.ts`).
const pinLayout = {
  'icon-anchor': 'bottom',
  'icon-ignore-placement': true,
  'icon-image': MARKER_IDS.point,
} as const

const unclustered = ['!', ['has', 'point_count']]
const isVague = ['==', ['get', 'vague'], true]
// An online class, stood at its place's centre (`onlineCentres`): never a pin, as it has no venue.
const isOnlineClass = ['==', ['get', 'online'], true]

export const unclusteredPointLayer: Props = {
  id: LAYER_IDS.unclusteredPoint,
  type: 'symbol',
  source: 'events',
  filter: ['all', unclustered, ['!', isVague], ['!', isOnlineClass]],
  layout: pinLayout,
}

/** How far around its stored point a listing with no real place might be (#15). */
export const VAGUE_RADIUS_KM = 3

/**
 * A selected listing with no point of its own draws its area as a soft circle of
 * `VAGUE_RADIUS_KM`, to scale (`selectedRingLayer`), and never unselected: one is a marker until
 * the visitor picks it (owner, 2026-12-03). The radius doubles with each zoom, which `exponential`
 * 2 interpolates exactly, and widens by `1 / cos(latitude)` as Mercator does — `cosLat` rides on
 * the selection's feature, since an expression cannot read a point's latitude.
 */
// The ring's edge is its own colour, partly see-through, so it reads as the area's limit and not
// as a second outline beside the pins' black or white one.
const ringPaint = (color: string, opacity: number): CircleLayerSpecification['paint'] => {
  const atEquator = (zoom: number) => ringRadiusPx(VAGUE_RADIUS_KM, zoom, 0)

  return {
    'circle-radius': [
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      0,
      ['/', atEquator(0), ['get', 'cosLat']],
      24,
      ['/', atEquator(24), ['get', 'cosLat']],
    ],
    'circle-color': color,
    'circle-opacity': opacity,
    'circle-stroke-color': color,
    'circle-stroke-opacity': 0.6,
    'circle-stroke-width': 1.5,
    'circle-pitch-alignment': 'map',
    'circle-pitch-scale': 'map',
  }
}

// No `icon-size`: the area art is rasterised at the size it shows (`markers.ts`).
const areaLayout = {
  'icon-allow-overlap': true,
  'icon-ignore-placement': true,
} as const

/**
 * A listing with no real place — resting, or at a street that names none, which the map treats
 * alike — at every zoom: the area marker with its glyph, at the ring's centre where the ring shows
 * (owner, 2026-12-03: never the ordinary pin). It keeps the listing clickable and hoverable past
 * the zoom where the ring is wider than the screen. ⚠ It marks the stored point, the town's
 * centre and not the venue; what stops that reading as a doorstep is the panel, which shows only
 * the town and offers no directions.
 */
export const vagueAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.vagueArea,
  type: 'symbol',
  source: 'events',
  filter: ['all', unclustered, isVague],
  layout: {
    ...areaLayout,
    'icon-image': AREA_MARKER_IDS.inactive,
  },
}

/**
 * An online class, at every zoom: the area marker with the online glyph, at its place's centre.
 * It clusters with the classes around it, and zoomed in it takes the ring a listing with no real
 * place takes, since its point is a place's centre and not a venue.
 */
export const onlineAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.onlineArea,
  type: 'symbol',
  source: 'events',
  filter: ['all', unclustered, isOnlineClass],
  layout: { ...areaLayout, 'icon-image': AREA_MARKER_IDS.online },
}

export const selectedPointLayer: SymbolLayerProps = {
  id: LAYER_IDS.selectedPoint,
  type: 'symbol',
  source: 'selection',
  layout: {
    'icon-anchor': 'bottom',
    'icon-ignore-placement': true,
    'icon-image': MARKER_IDS.pointSelected,
  },
}

// A selected or hovered listing with no point of its own keeps its glyph (`MapPoint.kind`).
const selectedAreaImage: ExpressionSpecification = [
  'match',
  ['get', 'kind'],
  'online',
  SELECTED_AREA_MARKER_IDS.online,
  'inactive',
  SELECTED_AREA_MARKER_IDS.inactive,
  MARKER_IDS.clusterSelected,
]

export const selectedAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.selectedArea,
  type: 'symbol',
  source: 'selection',
  layout: {
    'icon-size': 1.25,
    'icon-ignore-placement': true,
    'icon-image': selectedAreaImage,
  },
}

/**
 * The selected listing's ring, when it has no point of its own: drawn off the selection, so it
 * shows while the listing is still counted in a cluster, and at every zoom — a selected area stays
 * marked however close the visitor goes. In the selected colour. A factory, memoised like
 * `clusterLayer`, because the colour follows the brand.
 */
export const selectedRingLayer = (palette: PaletteRoles): Props => ({
  id: LAYER_IDS.selectedRing,
  type: 'circle',
  source: 'selection',
  paint: ringPaint(markerColors(palette)[MARKER_IDS.pointSelected].fill, 0.2),
})

// This is the card-hover highlight (issue #44). It reuses the selected
// marker images — larger and slightly translucent, so the hovered pin
// "pops" above the base points without a dedicated hover image. #17 brought
// the markers under the brand palette and added none: reusing the selected
// images is what makes the highlight follow a tenant's colors for free.
// It is fed by the `hover` source, not `selection`, and it
// is never added to `interactiveLayerIds`, so the highlight stays purely
// visual.
export const hoveredPointLayer: SymbolLayerProps = {
  id: LAYER_IDS.hoveredPoint,
  type: 'symbol',
  source: 'hover',
  layout: {
    'icon-anchor': 'bottom',
    // The art's full 34px width: the hovered pin pops above the others.
    'icon-size': 1 / PIN_SIZE,
    'icon-ignore-placement': true,
    'icon-image': MARKER_IDS.pointSelected,
  },
  paint: {
    'icon-opacity': 0.9,
  },
}

export const hoveredAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.hoveredArea,
  type: 'symbol',
  source: 'hover',
  layout: {
    'icon-size': 1.4,
    'icon-ignore-placement': true,
    'icon-image': selectedAreaImage,
  },
  paint: {
    'icon-opacity': 0.7,
  },
}

/**
 * The selected region's outline.
 *
 * A factory, like `clusterLayer`, and memoised the same way. This is a
 * debug-only layer, rendered behind `DEBUG_BOUNDARY` in `Map.tsx`, so nothing
 * on screen shows whether its color is right — the node lane asserts it
 * instead.
 */
export const boundsLayer = (palette: PaletteRoles, mode: ThemeMode): LayerProps => ({
  id: LAYER_IDS.bounds,
  type: 'line',
  source: 'bounds',
  layout: {
    'line-join': 'round',
    'line-cap': 'round',
  },
  paint: {
    // The brand solid stays visible on both basemaps: step 9 caps its
    // lightness in light mode and floors it in dark.
    'line-color': scaleHex(buildScale(seedOrDefault('primary', palette.primary), mode), SOLID_STEP),
    'line-width': 4,
  },
})
