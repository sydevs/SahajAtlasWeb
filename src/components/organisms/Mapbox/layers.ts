import type { CircleLayerSpecification, ExpressionSpecification } from 'mapbox-gl'
import type { LayerProps } from 'react-map-gl/mapbox'

import { MARKER_HIGHLIGHT, MARKER_IDS, markerColors } from './markers'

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
 * Two of the layers below are factories now, so `Mapbox.tsx` cannot read an id
 * off a layer object without building one. These ids are also a contract with
 * anything that inspects the map — a click handler matches on them, and
 * `INTERACTIVE_LAYER_IDS` lists them — so they stay stable while the paints
 * follow the palette.
 */
export const LAYER_IDS = {
  cluster: 'clusters',
  pin: 'pin',
  selectedPin: 'selected-pin',
  selectedArea: 'selected-area',
  hoveredPin: 'hovered-pin',
  hoveredArea: 'hovered-area',
  approximateArea: 'approximate-area',
  bounds: 'selected-bounds',
  onlineArea: 'online-area',
  selectedRing: 'selected-ring',
} as const

// The layers that answer clicks and hover, as one stable array: `<ReactMapGL>`
// takes this by identity, and a fresh literal per render would reflow the map.
// The hover highlights are deliberately absent — they stay purely visual.
export const INTERACTIVE_LAYER_IDS = [
  LAYER_IDS.cluster,
  LAYER_IDS.pin,
  LAYER_IDS.approximateArea,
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
    // (`toMapSource`), which `Mapbox.tsx`'s `clusterProperties` adds up as `classes`.
    'text-field': ['to-string', ['get', 'classes']],
    'text-font': ['DIN Offc Pro Bold', 'Arial Unicode MS Bold'],
    'text-size': 12,
  },
  paint: {
    'text-color': readableOn(markerColors(palette).primary.bubble.fill),
  },
})

const unclustered = ['!', ['has', 'point_count']]
const isApproximate = ['==', ['get', 'approximate'], true]
// A place's online classes (`onlinePlaces`): never a pin, as they have no venue.
const isOnlineClass = ['==', ['get', 'online'], true]

export const pinLayer: Props = {
  id: LAYER_IDS.pin,
  type: 'symbol',
  source: 'events',
  filter: ['all', unclustered, ['!', isApproximate], ['!', isOnlineClass]],
  // No `icon-size`: the pin art is rasterised at the size it shows (`markers.ts`).
  layout: {
    'icon-anchor': 'bottom',
    'icon-ignore-placement': true,
    'icon-image': MARKER_IDS.pin,
  },
}

/** How far around its stored point a listing with no real place might be (#15). */
export const APPROXIMATE_RADIUS_KM = 3

/**
 * A selected listing with no point draws its area as a soft circle of `APPROXIMATE_RADIUS_KM`, to
 * scale, and never unselected: one is a marker until the visitor picks it (owner, 2026-12-03). The
 * radius doubles per zoom, which `exponential` 2 interpolates exactly, and widens by
 * `1 / cos(latitude)` as Mercator does — `cosLat` rides on the feature, as no expression reads it.
 */
// The ring's edge is its own colour, partly see-through, so it reads as the area's limit and not
// as a second outline beside the pins' black or white one.
const ringPaint = (color: string, opacity: number): CircleLayerSpecification['paint'] => {
  const atEquator = (zoom: number) => ringRadiusPx(APPROXIMATE_RADIUS_KM, zoom, 0)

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
export const approximateAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.approximateArea,
  type: 'symbol',
  source: 'events',
  filter: ['all', unclustered, isApproximate],
  layout: {
    ...areaLayout,
    'icon-image': MARKER_IDS.approximateArea,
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
    'icon-image': MARKER_IDS.onlineArea,
    // The art at 0.8 (`markers.ts`), a pixel clear of the tip.
    'icon-offset': stepAsideFromPin(16),
  },
}

export const selectedPinLayer: SymbolLayerProps = {
  id: LAYER_IDS.selectedPin,
  type: 'symbol',
  source: 'selection',
  layout: {
    'icon-anchor': 'bottom',
    'icon-ignore-placement': true,
    'icon-image': MARKER_IDS.selectedPin,
  },
}

// A selected or hovered listing with no point of its own keeps its glyph (`MapPoint.kind`).
const selectedAreaImage: ExpressionSpecification = [
  'match',
  ['get', 'kind'],
  'online',
  MARKER_IDS.selectedOnlineArea,
  'approximate',
  MARKER_IDS.selectedApproximateArea,
  MARKER_IDS.selectedCluster,
]

export const selectedAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.selectedArea,
  type: 'symbol',
  source: 'selection',
  layout: {
    'icon-size': MARKER_HIGHLIGHT.bubble.selected.scale,
    'icon-ignore-placement': true,
    'icon-image': selectedAreaImage,
    'icon-offset': stepAsideFromPin(19),
  },
}

/**
 * The selected listing's ring, when it has no point of its own: drawn off its own source, so it
 * shows while the listing is still counted in a cluster, lies under every pin (`Mapbox.tsx` draws that
 * source first), and stays at every zoom. In the selected colour. A factory, memoised like
 * `clusterLayer`, because the colour follows the brand.
 */
export const selectedRingLayer = (palette: PaletteRoles): Props => ({
  id: LAYER_IDS.selectedRing,
  type: 'circle',
  source: 'selection-ring',
  paint: ringPaint(markerColors(palette).contrast.pin.fill, 0.2),
})

// This is the card-hover highlight (issue #44). It reuses the selected
// marker images — larger and slightly translucent, so the hovered pin
// "pops" above the base points without a dedicated hover image. #17 brought
// the markers under the brand palette and added none: reusing the selected
// images is what makes the highlight follow a tenant's colors for free.
// It is fed by the `hover` source, not `selection`, and it
// is never added to `interactiveLayerIds`, so the highlight stays purely
// visual.
export const hoveredPinLayer: SymbolLayerProps = {
  id: LAYER_IDS.hoveredPin,
  type: 'symbol',
  source: 'hover',
  layout: {
    'icon-anchor': 'bottom',
    'icon-size': MARKER_HIGHLIGHT.pin.hovered.scale,
    'icon-ignore-placement': true,
    'icon-image': MARKER_IDS.selectedPin,
  },
  paint: {
    'icon-opacity': MARKER_HIGHLIGHT.pin.hovered.opacity,
  },
}

export const hoveredAreaLayer: SymbolLayerProps = {
  id: LAYER_IDS.hoveredArea,
  type: 'symbol',
  source: 'hover',
  layout: {
    'icon-size': MARKER_HIGHLIGHT.bubble.hovered.scale,
    'icon-ignore-placement': true,
    'icon-image': selectedAreaImage,
    'icon-offset': stepAsideFromPin(19),
  },
  paint: {
    'icon-opacity': MARKER_HIGHLIGHT.bubble.hovered.opacity,
  },
}

/**
 * The brand line colour every brand-coloured line layer shares. Step 9 stays visible on both
 * basemaps: it caps its lightness in light mode and floors it in dark.
 */
const brandSolid = (palette: PaletteRoles, mode: ThemeMode) =>
  scaleHex(buildScale(seedOrDefault('primary', palette.primary), mode), SOLID_STEP)

/**
 * The selected region's outline: a factory, like `clusterLayer`, and memoised the same way. A
 * debug-only layer, rendered behind `DEBUG_BOUNDARY` in `Mapbox.tsx`, so nothing on screen shows
 * whether its color is right — the node lane asserts it instead.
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
    'line-color': brandSolid(palette, mode),
    'line-width': 4,
  },
})

// ===== REGION FOCUS ===== //

/** Mapbox's free country polygons, readable by every account (Boundaries v4 is licensed). */
export const COUNTRY_TILESET = 'mapbox://mapbox.country-boundaries-v1'

/** From here in, the exact coast has room for its islets, and the coarse one would look angular. */
const EXACT_COAST_ZOOM = 6

/** Out to here every outline stays at its thinnest: a heavier line crowds a zoomed-out coast. */
const THIN_OUTLINE_ZOOM = 6

/**
 * How strongly the map outside the focused place fades. A wash lightens and greys what is under it,
 * which reads as faded: Mapbox GL has no per-area saturation for a vector basemap.
 */
const WASH: Record<ThemeMode, { color: string; opacity: number }> = {
  light: { color: '#ffffff', opacity: 0.5 },
  dark: { color: '#0b0b0b', opacity: 0.45 },
}

/** Where a place's outline and fade are gone: past it the map shows a city, not the place. */
const FOCUS_END_ZOOM = 10

/** Full strength until one zoom before `FOCUS_END_ZOOM`, then out. */
const untilClose = (opacity: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  FOCUS_END_ZOOM - 1,
  opacity,
  FOCUS_END_ZOOM,
  0,
]

const shown = (on: boolean) => ({ visibility: on ? 'visible' : 'none' }) as const

/** The map's own copy of each country: the tileset holds one per worldview that draws it apart. */
const inWorldview = (worldview: string): ExpressionSpecification => [
  'any',
  ['==', ['get', 'worldview'], 'all'],
  ['in', worldview, ['get', 'worldview']],
]

/**
 * ⚠ One plain line, with no blurred second one: a coast of small islands draws so many lines so
 * close together that a blur merges them into a blob.
 */
const outline = (
  brand: string,
  on: boolean,
  layer: Pick<LayerProps, 'id' | 'source' | 'source-layer' | 'filter' | 'minzoom' | 'maxzoom'>,
): LayerProps => ({
  type: 'line',
  ...layer,
  layout: { ...shown(on), 'line-join': 'round', 'line-cap': 'round' },
  paint: {
    'line-color': brand,
    'line-width': ['interpolate', ['linear'], ['zoom'], THIN_OUTLINE_ZOOM, 1.75, 9, 2.5],
    'line-opacity': untilClose(1),
  },
})

/**
 * The focus layers, in drawing order: the fade outside the place, then its outline. A country is
 * read from `COUNTRY_TILESET` (its own source, `focus-countries`), so its borders are the ones the
 * basemap draws in the visitor's worldview. Zoomed out, its outline comes instead from
 * `focus-countries-coarse`, the same tileset capped at zoom 3, so Mapbox's own generalised coast —
 * which has no tiny islets or inlets — is stretched over the closer zooms. A state is read from its
 * shape (`focus-shape`) and the world with that shape cut out (`focus-mask`). Every layer exists
 * whatever is focused, hidden when off.
 */
export const focusLayers = (
  palette: PaletteRoles,
  mode: ThemeMode,
  worldview: string,
  focus: { countryCode: string | null; shape: boolean },
) => {
  const brand = brandSolid(palette, mode)
  const wash = { 'fill-color': WASH[mode].color, 'fill-opacity': untilClose(WASH[mode].opacity) }
  const country = focus.countryCode ?? ''
  const tiles = { source: 'focus-countries', 'source-layer': 'country_boundaries' } as const
  const own: ExpressionSpecification = [
    'all',
    inWorldview(worldview),
    ['==', ['get', 'iso_3166_1'], country],
  ]

  return {
    country: {
      // The tileset has no sea, so the sea and every lake fade from the basemap's own streets tiles
      // (`composite`, in both styles), which costs no source of its own.
      // shortcut: a lake inside the country fades too; cut it out if a big one ever reads wrong.
      water: {
        id: 'focus-country-water',
        type: 'fill',
        // shortcut: `composite` and `water` are names a Mapbox Studio style owns, edited outside
        // this repo, and mapbox-gl answers a missing source with an error event nothing reads — so
        // a rename there drops the sea fade in silence. Give the sea a source of ours if it does.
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
      outline: outline(brand, !!focus.countryCode, {
        id: 'focus-country-line',
        ...tiles,
        filter: own,
        minzoom: EXACT_COAST_ZOOM,
      }),
      coarseOutline: outline(brand, !!focus.countryCode, {
        id: 'focus-country-coarse-line',
        ...tiles,
        source: 'focus-countries-coarse',
        filter: own,
        maxzoom: EXACT_COAST_ZOOM,
      }),
    },
    region: {
      wash: {
        id: 'focus-region-wash',
        type: 'fill',
        source: 'focus-mask',
        layout: shown(focus.shape),
        paint: wash,
      } as LayerProps,
      outline: outline(brand, focus.shape, { id: 'focus-region-line', source: 'focus-shape' }),
    },
  }
}
