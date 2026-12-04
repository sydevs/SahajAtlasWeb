import type { CircleLayerSpecification, ExpressionSpecification } from 'mapbox-gl'
import type { LayerProps } from 'react-map-gl/mapbox'
import type { RegionFocusOptions } from '@/hooks/use-region-focus'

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

// ===== REGION FOCUS (prototype) ===== //

/** The region-focus layers' ids: one set over the vector tileset, one over the stand-in shapes. */
export const FOCUS_LAYER_IDS = {
  tiles: {
    wash: 'focus-tiles-wash',
    fill: 'focus-tiles-fill',
    glow: 'focus-tiles-glow',
    outline: 'focus-tiles-outline',
  },
  shape: {
    wash: 'focus-shape-wash',
    fill: 'focus-shape-fill',
    glow: 'focus-shape-glow',
    outline: 'focus-shape-outline',
  },
} as const

/** Mapbox's free country polygons: every account can read them (Boundaries v4 answers 402). */
export const COUNTRY_TILESET = 'mapbox://mapbox.country-boundaries-v1'

export type FocusStyle = Pick<RegionFocusOptions, 'highlight' | 'outside'>

/** Where the focused shape comes from: the tileset, filtered to one country, or our own GeoJSON. */
export type FocusSource =
  { kind: 'tiles'; iso: string | null; worldview: string } | { kind: 'shape' }

type Washed = Exclude<FocusStyle['outside'], 'normal'>

const WASH: Record<ThemeMode, { color: string } & Record<Washed, number>> = {
  // A white wash lightens and greys what is under it, which reads as faded: Mapbox GL has no
  // per-area saturation for a vector basemap.
  light: { color: '#ffffff', subtle: 0.3, fade: 0.5, strong: 0.72 },
  dark: { color: '#0b0b0b', subtle: 0.28, fade: 0.45, strong: 0.65 },
}

const shown = (on: boolean) => ({ visibility: on ? 'visible' : 'none' }) as const

/**
 * The four focus layers for one source: the wash outside, the tint inside, a soft glow and the
 * line. Always all four, hidden when off, so they keep the place `Map.tsx` mounted them in — under
 * every marker — rather than landing on top when switched on.
 */
export const focusLayers = (
  palette: PaletteRoles,
  mode: ThemeMode,
  style: FocusStyle,
  source: FocusSource,
  active: boolean,
): Record<'wash' | 'fill' | 'glow' | 'outline', LayerProps> => {
  const brand = scaleHex(buildScale(seedOrDefault('primary', palette.primary), mode), SOLID_STEP)
  const tint = style.highlight === 'tint' || style.highlight === 'both'
  const line = style.highlight === 'outline' || style.highlight === 'both'
  const washed = style.outside !== 'normal'
  const washPaint = {
    'fill-color': WASH[mode].color,
    'fill-opacity': washed ? WASH[mode][style.outside as Washed] : 0,
  }
  const ids = FOCUS_LAYER_IDS[source.kind]
  const base =
    source.kind === 'tiles'
      ? ({ source: 'focus-tiles', 'source-layer': 'country_boundaries' } as const)
      : ({ source: 'focus-shape' } as const)
  // The tileset holds each country once per worldview it differs in, so only the map's own counts.
  const inWorldview: ExpressionSpecification | null =
    source.kind === 'tiles'
      ? ['any', ['==', ['get', 'worldview'], 'all'], ['in', source.worldview, ['get', 'worldview']]]
      : null
  const isFocus: ExpressionSpecification | null =
    source.kind === 'tiles'
      ? ['all', inWorldview!, ['==', ['get', 'iso_3166_1'], source.iso ?? '']]
      : null
  const tilesOn = source.kind === 'shape' || !!source.iso

  return {
    wash:
      source.kind === 'tiles'
        ? {
            id: ids.wash,
            type: 'fill',
            ...base,
            // Every other country; the sea is `focusWaterLayer`'s.
            filter: ['all', inWorldview!, ['!=', ['get', 'iso_3166_1'], source.iso ?? '']],
            layout: shown(active && tilesOn && washed),
            paint: washPaint,
          }
        : {
            id: ids.wash,
            type: 'fill',
            source: 'focus-mask',
            layout: shown(active && washed),
            paint: washPaint,
          },
    fill: {
      id: ids.fill,
      type: 'fill',
      ...base,
      ...(isFocus && { filter: isFocus }),
      layout: shown(active && tilesOn && tint),
      paint: { 'fill-color': brand, 'fill-opacity': 0.07 },
    },
    glow: {
      id: ids.glow,
      type: 'line',
      ...base,
      ...(isFocus && { filter: isFocus }),
      layout: { ...shown(active && tilesOn && line), 'line-join': 'round' },
      paint: { 'line-color': brand, 'line-width': 8, 'line-blur': 4, 'line-opacity': 0.25 },
    },
    outline: {
      id: ids.outline,
      type: 'line',
      ...base,
      ...(isFocus && { filter: isFocus }),
      layout: {
        ...shown(active && tilesOn && line),
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': brand,
        'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1.5, 8, 2.5],
      },
    },
  }
}

/**
 * The sea and every lake under the tiles' wash, which covers only land: the country tileset has no
 * ocean. It reads the basemap's own streets tiles (`composite`, both styles), so it costs no extra
 * source. shortcut: a lake inside the focused country fades too; cut it out with a finer shape.
 */
export const focusWaterLayer = (
  mode: ThemeMode,
  style: FocusStyle,
  active: boolean,
): LayerProps => ({
  id: 'focus-tiles-water',
  type: 'fill',
  source: 'composite',
  'source-layer': 'water',
  layout: shown(active && style.outside !== 'normal'),
  paint: {
    'fill-color': WASH[mode].color,
    'fill-opacity': style.outside === 'normal' ? 0 : WASH[mode][style.outside],
  },
})

/** How faint a marker outside the focus is, when the markers dim. */
export const OUTSIDE_MARKER_OPACITY = 0.3
/** How small a marker outside the focus is, when the markers shrink. */
export const OUTSIDE_MARKER_SCALE = 0.6

// `inside` is 1 on every feature in the focus (`toMapSource`), and a bubble's is the sum of its
// classes' (`Map.tsx`'s cluster properties), so one test reads pins and bubbles alike.
const isInside: ExpressionSpecification = ['>', ['coalesce', ['get', 'inside'], 1], 0]
const insideOr = (outside: number, inside = 1): ExpressionSpecification => [
  'case',
  isInside,
  inside,
  outside,
]

/**
 * A marker layer that fades or shrinks its features outside the focus; the layer itself when `how`
 * is unset. The marker layers set no `icon-size` (their art is rasterised at the size it shows),
 * so a size here scales that art.
 */
export function markOutside<T extends LayerProps>(layer: T, how: 'dim' | 'shrink' | null): T {
  if (!how) return layer
  const paint = (layer as { paint?: Record<string, unknown> }).paint ?? {}
  const layout = (layer as { layout?: Record<string, unknown> }).layout ?? {}
  const text = layout['text-field'] !== undefined

  if (how === 'shrink') {
    const textSize = typeof layout['text-size'] === 'number' ? layout['text-size'] : 16

    return {
      ...layer,
      layout: {
        ...layout,
        'icon-size': insideOr(OUTSIDE_MARKER_SCALE),
        ...(text && { 'text-size': insideOr(textSize * OUTSIDE_MARKER_SCALE, textSize) }),
      },
    } as T
  }

  return {
    ...layer,
    paint: {
      ...paint,
      'icon-opacity': insideOr(OUTSIDE_MARKER_OPACITY),
      ...(text && { 'text-opacity': insideOr(OUTSIDE_MARKER_OPACITY) }),
    },
  } as T
}
