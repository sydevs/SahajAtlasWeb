import type { MapRef } from 'react-map-gl/mapbox'

import {
  buildPalette,
  darkenForWhite,
  DEFAULT_SEEDS,
  HOVER_STEP,
  scaleHex,
  seedOrDefault,
  shiftHex,
  SOLID_STEP,
  type PaletteRoles,
  type ThemeMode,
} from '@/config/theme/palette'

// App-owned marker images, registered on the map at runtime, so the map's iconography stops
// depending on whichever sprite a Studio style happens to carry: the dark style carried no teardrop
// `point` and no `cluster-selected`, so in dark mode a single unclustered event rendered as
// nothing. Names are `sy-`-prefixed, so they can never collide with a style sprite.

// A pin carries a fixed edge for the style it is drawn on, so the brand colour is never measured
// against the basemap. A bubble carries its own translucent ring instead (below).
//
// Measured once from each Studio style's own JSON — the two ids are in `map-lib.ts`'s
// `MAP_STYLES`. Light `ck7g6nag70rn11io09f45odkq`: land `#f3ead8`, water `#78bced`. Dark
// `cl4nw934f001j14l8jnof3a7w`: land `#5a8bbf`, water `#33567a`.
//
// ⚠ **Dark edge on the light map, pale edge on the dark one — the opposite of intuition.** The
// dark style is mid-toned and its land is LIGHTER than its water, so black reaches only 2.74:1 on
// that water while white reaches 1.20:1 on the light style's land. Do not swap them to match.
export const MARKER_OUTLINE: Record<ThemeMode, string> = {
  light: '#000000',
  dark: '#ffffff',
}

/** The basemap colours each outline is measured against (`markers.outline.test.ts`). */
export const BASEMAP_SURFACES: Record<ThemeMode, { land: string; water: string }> = {
  light: { land: '#f3ead8', water: '#78bced' },
  dark: { land: '#5a8bbf', water: '#33567a' },
}

// The pin's edge: thin enough to read as an edge rather than a second colour. The
// canvas clips the outer 0.1–0.2 units at the head's left edge and the tip, where
// the pin meets the map anyway.
const OUTLINE_WIDTH = 1.2

const RING_OPACITY = 0.706

// The map's marks take their colours from the LIGHT-mode palette in both modes.
// The dark basemap is mid-toned and washed out, so a dark-mode solid — lifted to
// read on the near-black panel — washes out on it too.
const MARKER_MODE: ThemeMode = 'light'

// Each image is rasterised at the size it is shown and at the screen's own pixel
// ratio, so Mapbox draws it 1:1. ⚠ Never shrink one with `icon-size` instead:
// Mapbox resamples a scaled icon from its atlas with no mipmaps, which
// stair-steps a thin edge (the pins' outline, measured at 2× and 1×).
type MarkerImage = {
  /** The bitmap's size in device pixels. */
  width: number
  height: number
  /** Device pixels per CSS pixel, for `addImage`, so the image shows at its logical size. */
  ratio: number
  svg: string
}

// `width` and `height` are the art's logical size, which its viewBox keeps;
// `scale` is how large it shows, relative to that.
const svg = (
  width: number,
  height: number,
  body: string,
  ratio: number,
  scale = 1,
): MarkerImage => {
  const pixelWidth = Math.round(width * scale * ratio)
  const pixelHeight = Math.round(height * scale * ratio)

  return {
    width: pixelWidth,
    height: pixelHeight,
    ratio,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
  }
}

// The teardrop pin: a 15px-radius head centered at (15.5, 16), tangent sides converging on the tip
// at (15.5, 37.6), a white center dot and the Studio sprite's soft drop shadow. The tip sits on the
// image's bottom edge, which `icon-anchor: 'bottom'` pins to the coordinate, so the viewport cannot
// grow downward. The shadow's offset and blur land inside 34×38 rather than squared off by it.
/** The teardrop pin's art width, in its own units. */
const PIN_WIDTH = 34

/** How large a pin shows, relative to its art: `PIN_WIDTH × PIN_SIZE` CSS px wide. */
const PIN_SIZE = 0.85

// This is the bubble: a solid disc inside a wider translucent ring.
// The ring is the whole edge: no outline, which clashed with it.
// The disc is opaque, so a pale feature underneath cannot thin what it carries.
const BUBBLE_WIDTH = 38

// A bubble with an icon is smaller than a cluster's, so it never reads as one. A selected area
// marker draws at full size, and its layer scales it up further (`MARKER_HIGHLIGHT`).
const ICON_BUBBLE_SIZE = 0.8
// A glyph is always white, a graphic needing WCAG's 3:1, so a fill too light for it is darkened
// to carry it. ⚠ The ladder's bubble fills all reach 3:1 today (`markers.test.ts` holds that for
// pale brands too), so there this guards a palette change rather than changing any fill now.
const GLYPH_CONTRAST = 3

// Lucide's own paths (ISC) under Lucide's own names, stroked as the interface draws them. ⚠ As
// text, since Mapbox takes an image and never a React icon. `MARKER_SPECS` says what each means.
const MARKER_ICONS = {
  monitor:
    '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  move: '<path d="M12 2v20"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/>',
} as const

type MarkerIcon = keyof typeof MARKER_ICONS

/** The brand colour a marker takes. The map draws a highlighted one in `contrast`. */
type MarkerColor = 'primary' | 'contrast'

export type MarkerSpec = {
  /** The marker's form. */
  shape: 'pin' | 'bubble'
  /** The glyph drawn on it. Absent, a pin carries its dot and a bubble nothing (a count is text). */
  icon?: MarkerIcon
  /** The brand colour it takes. */
  color?: MarkerColor
  /** How large it shows relative to its art; each shape has its own default. */
  scale?: number
}

/**
 * How a highlight is drawn over the selected art, by `layers.ts`. The hovered pin takes its
 * art's full width, so it pops above the others.
 */
export const MARKER_HIGHLIGHT = {
  pin: { selected: { scale: 1, opacity: 1 }, hovered: { scale: 1 / PIN_SIZE, opacity: 0.9 } },
  bubble: { selected: { scale: 1.25, opacity: 1 }, hovered: { scale: 1.4, opacity: 0.7 } },
} as const

/** How large a marker's art shows where its spec does not say. */
export const markerScale = ({ shape, icon, scale }: MarkerSpec): number =>
  scale ?? (shape === 'pin' ? PIN_SIZE : icon ? ICON_BUBBLE_SIZE : 1)

const glyph = (icon: MarkerIcon, place: string) =>
  `<g transform="${place}" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${MARKER_ICONS[icon]}</g>`

/**
 * One marker's art, and the only place any is drawn: `markerImages` registers these with the map,
 * which can draw nothing but an image, and `MapMarker` shows the same ones in an `<img>`.
 */
export function markerImage(
  spec: MarkerSpec,
  colors: MarkerColors,
  mode: ThemeMode,
  ratio: number,
): MarkerImage {
  const { shape, icon, color = 'primary' } = spec
  const legible = (fill: string) => (icon ? darkenForWhite(fill, GLYPH_CONTRAST) : fill)

  if (shape === 'pin') {
    const { fill } = colors[color].pin

    return svg(
      PIN_WIDTH,
      38,
      `<defs>
    <filter id="shadow" x="-40%" y="-40%" width="200%" height="200%">
      <feDropShadow dx="1.2" dy="0.8" stdDeviation="0.9" flood-color="#4A5350" flood-opacity="0.45"/>
    </filter>
  </defs>
  <path d="M4.71 26.42a15 15 0 1 1 21.58 0L15.5 37.6Z" fill="${legible(fill)}" filter="url(#shadow)" stroke="${MARKER_OUTLINE[mode]}" stroke-width="${OUTLINE_WIDTH}" stroke-linejoin="round"/>
  ${icon ? glyph(icon, 'translate(5.9 6.4) scale(0.8)') : '<circle cx="15.5" cy="16" r="4.5" fill="#FFFFFF"/>'}`,
      ratio,
      markerScale(spec),
    )
  }

  const { fill, ring } = colors[color].bubble

  return svg(
    BUBBLE_WIDTH,
    BUBBLE_WIDTH,
    `<circle cx="19" cy="19" r="19" fill="${ring}" fill-opacity="${RING_OPACITY}"/>
  <circle cx="19" cy="19" r="13.8" fill="${legible(fill)}"/>${icon ? `\n  ${glyph(icon, 'translate(10 10) scale(0.75)')}` : ''}`,
    ratio,
    markerScale(spec),
  )
}

/**
 * Every marker image the map registers, referenced by `icon-image` in `layers.ts`. Three shapes —
 * a **pin** (one class at its venue), a **cluster** (several classes, counted) and an **area
 * marker** (a listing with no point of its own, by `MapPoint.kind`) — and `selected` before the name
 * for the highlight, as the layers and `LAYER_IDS` name them. `docs/rules/mapbox.md` has the words.
 */
export const MARKER_IDS = {
  pin: 'sy-pin',
  selectedPin: 'sy-selected-pin',
  cluster: 'sy-cluster',
  selectedCluster: 'sy-selected-cluster',
  onlineArea: 'sy-online-area',
  selectedOnlineArea: 'sy-selected-online-area',
  approximateArea: 'sy-approximate-area',
  selectedApproximateArea: 'sy-selected-approximate-area',
} as const

const MARKER_SPECS: Record<(typeof MARKER_IDS)[keyof typeof MARKER_IDS], MarkerSpec> = {
  [MARKER_IDS.pin]: { shape: 'pin' },
  [MARKER_IDS.selectedPin]: { shape: 'pin', color: 'contrast' },
  [MARKER_IDS.cluster]: { shape: 'bubble' },
  [MARKER_IDS.selectedCluster]: { shape: 'bubble', color: 'contrast' },
  // A class you join from a screen.
  [MARKER_IDS.onlineArea]: { shape: 'bubble', icon: 'monitor' },
  [MARKER_IDS.selectedOnlineArea]: {
    shape: 'bubble',
    icon: 'monitor',
    color: 'contrast',
    scale: 1,
  },
  // A class with no real place — resting, meeting only on request, or at a street that names no
  // place, which the map treats alike.
  [MARKER_IDS.approximateArea]: { shape: 'bubble', icon: 'moon' },
  [MARKER_IDS.selectedApproximateArea]: {
    shape: 'bubble',
    icon: 'moon',
    color: 'contrast',
    scale: 1,
  },
}

/** A pin's fill. Its edge is the basemap's (`MARKER_OUTLINE`), not a brand colour. */
type PinColors = { fill: string }
/** A bubble's two colors: the disc, and the translucent ring around it. */
type BubbleColors = { fill: string; ring: string }

export type MarkerColors = Readonly<Record<MarkerColor, { pin: PinColors; bubble: BubbleColors }>>

// Through `buildPalette`, not `buildScale`, so the selected pair carries `selected-distinct` — the
// check that keeps it from matching every pin around it. The pin is the ramp's solid; the cluster
// disc is its hovered solid, one tone deeper, so a circle reads as the heavier mark and carries its
// count: white at 4.7:1 on the default green, where the solid would give 3.5:1.
function deriveMarkerColors(primarySeed: string, contrastSeed: string): MarkerColors {
  const built = buildPalette({ primary: primarySeed, contrast: contrastSeed }, MARKER_MODE)
  const pair = (role: MarkerColor) => {
    // Both seeds are usable (`seedOrDefault`), so `buildPalette` built both roles.
    const { scale } = built[role]!
    const fill = scaleHex(scale, SOLID_STEP)
    // A bubble's pale halo, taken from the role's solid rather than the deeper disc so
    // it stays pale. The cap keeps a light fill's ring a colour rather than white.
    const ring = shiftHex(fill, { lightness: 34, saturation: -11, maxLightness: 82 })

    return { pin: { fill }, bubble: { fill: scaleHex(scale, HOVER_STEP), ring } }
  }

  return { primary: pair('primary'), contrast: pair('contrast') }
}

/** What an embed with no tenant seed renders: `DEFAULT_SEEDS`, by a tenant's own rules. */
export const DEFAULT_MARKER_COLORS: MarkerColors = deriveMarkerColors(
  DEFAULT_SEEDS.primary,
  DEFAULT_SEEDS.contrast,
)

/**
 * The marker images' colors for a resolved palette, the same in both modes
 * (`MARKER_MODE`).
 *
 * Pure, and the only thing in this module that is: `markers.ts` must stay
 * importable with no DOM, and the node lane asserts these values.
 *
 * A role with no usable seed takes its `DEFAULT_SEEDS` entry, per role rather
 * than per palette, and goes through the same rules as a tenant's.
 */
export function markerColors(palette: PaletteRoles): MarkerColors {
  const primary = seedOrDefault('primary', palette.primary)
  const contrast = seedOrDefault('contrast', palette.contrast)

  // ⚠ The same object, not an equal one. `Mapbox.tsx` memoises this and the
  // registration effect depends on it, so a new identity costs an unbranded
  // embed a re-subscription and four rebuilt SVGs.
  if (primary === DEFAULT_SEEDS.primary && contrast === DEFAULT_SEEDS.contrast) {
    return DEFAULT_MARKER_COLORS
  }

  return deriveMarkerColors(primary, contrast)
}

/**
 * Every marker image in the given colors, with the pins edged for `mode`'s
 * basemap, rasterised at `ratio` device pixels per CSS pixel.
 *
 * This is a Map, not an object literal. The `styleimagemissing` event carries
 * whatever `icon-image` asked for, including the basemap's own layers. An id
 * like `constructor` would resolve up an object's prototype chain to a
 * non-marker.
 */
export function markerImages(
  colors: MarkerColors,
  mode: ThemeMode,
  ratio: number,
): Map<string, MarkerImage> {
  return new Map(
    Object.entries(MARKER_SPECS).map(([id, spec]) => [id, markerImage(spec, colors, mode, ratio)]),
  )
}

// Every cache below is keyed by this, not by the image id alone: a palette change and a light/dark
// flip both produce different art for the same id, and the SVG string IS the art, so this cannot
// miss a difference. The pins' edge is per basemap, so at most one entry per image per mode
// survives an ordinary visit — eight per embed — and none of them needs eviction.
const artKey = (id: string, { svg }: MarkerImage) => `${id}|${svg}`

// Each id is decoded once and kept — `addImage` extracts the pixels, so one element can be re-added
// freely. A style switch drops every runtime image and re-fires `styleimagemissing`; with the cache
// warm the images return SYNCHRONOUSLY inside that event, where a microtask is already too late.
// `Image` stays untouched until `registerMarkerImages` runs, keeping this import node-lane safe.

// shortcut: an embed's first switch into a mode decodes that mode's pins, so they land a tick after
// the new style's first frame rather than on it. Measure before warming the other mode at mount,
// which costs every visitor the decodes.

// shortcut: a `clients` preview session repaints per colour-picker message, and each new palette
// retains four more bitmaps for the life of that tab — about 86 KB a palette, in one manager's own
// admin iframe. Evict least-recently-used once a session is measured holding more than a few
// megabytes, or once anything but a preview changes the palette continuously.
const decoded = new Map<string, HTMLImageElement>()
// In-flight decodes, so the cold start pays for each image ONCE: Mapbox re-fires
// `styleimagemissing` per missing id per tile batch, and none of those repeats sees a `decoded`
// entry until the first decode resolves.
const decoding = new Map<string, Promise<HTMLImageElement>>()
// Images whose decode failed, so this stops retrying until the next style load. A failed decode
// leaves `decoding`, since a rejected promise left there would poison the image for the life of the
// page — a host whose CSP omits `img-src data:` would lose every pin permanently. Retrying on that
// alone would loop, though: per missing id PER TILE BATCH, four `Image`s and four errors a batch.
const failed = new Set<string>()

/**
 * One marker's art as an inline `data:` URI, which is why a host's `img-src` needs `data:`
 * (`docs/embedding.md`). No network, in a `<img>` of our own as much as in the map's atlas.
 */
export const markerDataUri = ({ svg }: MarkerImage): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** Rasterise one marker SVG via an inline data URI (no network). */
function decodeMarker(key: string, marker: MarkerImage) {
  const pending = decoding.get(key)

  if (pending) return pending

  const image = new Image(marker.width, marker.height)

  image.src = markerDataUri(marker)

  const decode = image.decode().then(() => {
    decoded.set(key, image)

    return image
  })

  decode.catch(() => {
    decoding.delete(key)
    failed.add(key)
  })
  decoding.set(key, decode)

  return decode
}

/**
 * Register the marker images with a map, and keep them registered. Returns an unsubscribe.
 *
 * `styleimagemissing` is Mapbox's own hook for supplying an icon a style lacks. It re-fires after
 * every style load, the initial one and the style a light/dark switch swaps in included. The pins'
 * edge follows `mode`, so `Mapbox.tsx` re-subscribes on a switch as it does on a palette change.
 *
 * `colors` repaints a live map in place: call this again with a new set, as the effect in `Mapbox.tsx`
 * does, and each image whose colors changed is removed and added again.
 */
export function registerMarkerImages(
  map: MapRef,
  colors: MarkerColors,
  mode: ThemeMode,
): () => void {
  // shortcut: read once per subscription, so a window dragged to a screen with
  // another pixel ratio keeps the old bitmaps, scaled, until the next palette or
  // theme change. Listen for the ratio's own media query if that is ever seen.
  const ratio = window.devicePixelRatio || 1
  const images = markerImages(colors, mode, ratio)
  // What this subscription has already put on the map. Mapbox re-fires `styleimagemissing` per
  // missing id PER TILE BATCH, and without this each repeat would replace the image again. It
  // needs no color of its own: they are fixed for one subscription's life, and a style load
  // dropping the image underneath is what `map.hasImage` beside it answers.
  const registered = new Map<string, string>()
  // The unsubscribe sets this: a decode resolving after the map is gone must not touch it.
  // `hasImage` short-circuits on a removed map's missing style, so the `addImage` behind it would
  // have Mapbox lazily build a fresh Style and worker dispatcher for a dead map. Benign today only
  // because `Mapbox.tsx` passes `reuseMaps`, and this module should not depend on that guarantee.
  let cancelled = false

  // A missing marker is cosmetic. This must never crash the map's tree, and
  // it runs synchronously inside an effect or a Mapbox event.
  const onError = (id: string) => (error: unknown) =>
    console.error(`Failed to add map marker "${id}"`, error)

  // An id the style already carries is removed first: a second `addImage` on a live id makes Mapbox
  // fire an `error` event. ⚠ Not `updateImage`: it leaves the icon-atlas patch for a later frame,
  // and a frame that re-evaluates the style first discards it — a palette change starts the cluster
  // count's paint transition, which is exactly that, so the pins kept their old colors (3.34.1).
  const place = (id: string, key: string, image: HTMLImageElement) => {
    // Both call sites below can run synchronously, so this guards rather than
    // leaving it to the decode path's `.catch`.
    try {
      if (map.hasImage(id)) map.removeImage(id)
      map.addImage(id, image, { pixelRatio: ratio })

      registered.set(id, key)
    } catch (error) {
      onError(id)(error)
    }
  }

  // Already on the map in these colors. A style load drops the image without
  // telling this module, so the id's presence is checked too.
  const current = (id: string, key: string) => registered.get(id) === key && map.hasImage(id)

  const add = (id: string) => {
    const marker = images.get(id)

    if (!marker) return

    const key = artKey(id, marker)

    if (failed.has(key) || current(id, key)) return

    const cached = decoded.get(key)

    if (cached) return place(id, key, cached)

    decodeMarker(key, marker)
      // Two things can have happened while the SVG decoded. A style, palette or mode change
      // re-runs the effect and unsubscribes this closure first, so `cancelled` keeps a stale
      // decode from painting over the colors that replaced it. And several `styleimagemissing`
      // repeats queue on this one promise, so without re-asking `current` each uploads again.
      .then((image) => {
        if (!cancelled && !current(id, key)) place(id, key, image)
      })
      .catch(onError(id))
  }
  const onMissing = (event: { id: string }) => add(event.id)
  // A new style is the one sensible moment to retry a failed decode. This is
  // when the images are wanted again anyway, and it bounds retries at one
  // per id per style.
  const onStyleLoad = () => failed.clear()

  map.on('styleimagemissing', onMissing)
  map.on('style.load', onStyleLoad)
  // Starts the decodes now rather than waiting for the first tile batch to ask: react-map-gl hands
  // the map over BEFORE the style has loaded, so this eager pass usually only warms the cache and
  // `styleimagemissing` lands the images. It is also what repaints a live map — a palette change
  // re-runs the effect rather than reloading the style, so nothing else asks again.
  images.forEach((_marker, id) => add(id))

  return () => {
    cancelled = true
    map.off('styleimagemissing', onMissing)
    map.off('style.load', onStyleLoad)
  }
}
