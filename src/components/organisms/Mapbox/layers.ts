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
    // The classes inside, not the features: a place's online classes are one feature
    // (`toMapSource`), which `Map.tsx`'s `clusterProperties` adds up as `classes`.
    'text-field': ['to-string', ['get', 'classes']],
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
// A place's online classes (`onlinePlaces`): never a pin, as they have no venue.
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
 * Where a place's point is an in-person class's too, the online marker sits just under that pin's
 * tip rather than over it, so both stay whole and clickable. In px at the layer's own `icon-size`:
 * the area art's radius, 19, at the size each layer draws it.
 */
const stepAsideFromPin = (radiusPx: number): ExpressionSpecification => [
  'case',
  ['==', ['get', 'onVenue'], true],
  ['literal', [0, radiusPx]],
  ['literal', [0, 0]],
]

/**
 * A place's online classes, at every zoom: one area marker with the online glyph at the place's
 * point, counted in the clusters by how many classes it holds.
 */
export const onlineAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.onlineArea,
  type: 'symbol',
  source: 'events',
  filter: ['all', unclustered, isOnlineClass],
  layout: {
    ...areaLayout,
    'icon-image': AREA_MARKER_IDS.online,
    // The art at 0.8 (`markers.ts`), a pixel clear of the tip.
    'icon-offset': stepAsideFromPin(16),
  },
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
    'icon-offset': stepAsideFromPin(19),
  },
}

/**
 * The selected listing's ring, when it has no point of its own: drawn off its own source, so it
 * shows while the listing is still counted in a cluster, lies under every pin (`Map.tsx` draws that
 * source first), and stays at every zoom. In the selected colour. A factory, memoised like
 * `clusterLayer`, because the colour follows the brand.
 */
export const selectedRingLayer = (palette: PaletteRoles): Props => ({
  id: LAYER_IDS.selectedRing,
  type: 'circle',
  source: 'selection-ring',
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
    'icon-offset': stepAsideFromPin(19),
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
/**
 * The brand line colour the two brand-coloured line layers share. Step 9 stays visible on both
 * basemaps: it caps its lightness in light mode and floors it in dark.
 */
const brandSolid = (palette: PaletteRoles, mode: ThemeMode) =>
  scaleHex(buildScale(seedOrDefault('primary', palette.primary), mode), SOLID_STEP)

export const boundsLayer = (palette: PaletteRoles, mode: ThemeMode): LayerProps => ({
  id: LAYER_IDS.bounds,
  type: 'line',
  source: 'bounds',
  layout: {
    'line-join': 'round',
    'line-cap': 'round',
  },
  paint: {
    'line-color': brandSolid(palette, mode),
    'line-width': 4,
  },
})

// ===== REGION FOCUS ===== //

/** Mapbox's free country polygons, readable by every account (Boundaries v4 is licensed). */
export const COUNTRY_TILESET = 'mapbox://mapbox.country-boundaries-v1'

/**
 * How strongly the map outside the focused place fades. A wash lightens and greys what is under it,
 * which reads as faded: Mapbox GL has no per-area saturation for a vector basemap.
 */
const WASH: Record<ThemeMode, { color: string; opacity: number }> = {
  light: { color: '#ffffff', opacity: 0.5 },
  dark: { color: '#0b0b0b', opacity: 0.45 },
}

const shown = (on: boolean) => ({ visibility: on ? 'visible' : 'none' }) as const

/** The map's own copy of each country: the tileset holds one per worldview that draws it apart. */
const inWorldview = (worldview: string): ExpressionSpecification => [
  'any',
  ['==', ['get', 'worldview'], 'all'],
  ['in', worldview, ['get', 'worldview']],
]

const outline = (
  brand: string,
  on: boolean,
  source: Pick<LayerProps, 'source' | 'source-layer' | 'filter'>,
  id: string,
): LayerProps[] => [
  {
    id: `${id}-glow`,
    type: 'line',
    ...source,
    layout: { ...shown(on), 'line-join': 'round' },
    paint: { 'line-color': brand, 'line-width': 8, 'line-blur': 4, 'line-opacity': 0.25 },
  } as LayerProps,
  {
    id: `${id}-line`,
    type: 'line',
    ...source,
    layout: { ...shown(on), 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': brand,
      'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1.5, 8, 2.5],
    },
  } as LayerProps,
]

/**
 * The focus layers, in drawing order: the fade outside the place, then its outline. A country is
 * read from `COUNTRY_TILESET` (its own source, `focus-countries`), so its borders are the ones the
 * basemap draws in the visitor's worldview; a state from its shape (`focus-shape`) and the world
 * with that shape cut out (`focus-mask`). Every layer exists whatever is focused, hidden when off.
 */
export const focusLayers = (
  palette: PaletteRoles,
  mode: ThemeMode,
  worldview: string,
  focus: { countryCode: string | null; shape: boolean },
) => {
  const brand = brandSolid(palette, mode)
  const wash = { 'fill-color': WASH[mode].color, 'fill-opacity': WASH[mode].opacity }
  const country = focus.countryCode ?? ''
  const tiles = { source: 'focus-countries', 'source-layer': 'country_boundaries' } as const

  return {
    country: {
      // The tileset has no sea, so the sea and every lake fade from the basemap's own streets tiles
      // (`composite`, in both styles), which costs no source of its own.
      // shortcut: a lake inside the country fades too; cut it out if a big one ever reads wrong.
      // shortcut: `composite` and `water` are names a Mapbox Studio style owns, edited outside this
      // repo, and mapbox-gl answers a missing source with an error event nothing reads — so a
      // rename there drops the sea fade in silence. Give the sea a source of ours if that happens.
      water: {
        id: 'focus-country-water',
        type: 'fill',
        source: 'composite',
        'source-layer': 'water',
        layout: shown(!!focus.countryCode),
        paint: wash,
      } as LayerProps,
      wash: {
        id: 'focus-country-wash',
        type: 'fill',
        ...tiles,
        filter: ['all', inWorldview(worldview), ['!=', ['get', 'iso_3166_1'], country]],
        layout: shown(!!focus.countryCode),
        paint: wash,
      } as LayerProps,
      outline: outline(
        brand,
        !!focus.countryCode,
        {
          ...tiles,
          filter: ['all', inWorldview(worldview), ['==', ['get', 'iso_3166_1'], country]],
        },
        'focus-country',
      ),
    },
    region: {
      wash: {
        id: 'focus-region-wash',
        type: 'fill',
        source: 'focus-mask',
        layout: shown(focus.shape),
        paint: wash,
      } as LayerProps,
      outline: outline(brand, focus.shape, { source: 'focus-shape' }, 'focus-region'),
    },
  }
}
