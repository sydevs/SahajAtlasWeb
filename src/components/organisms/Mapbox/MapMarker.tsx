import { useMemo } from 'react'

import {
  MARKER_HIGHLIGHT,
  MARKER_IDS,
  type MarkerSpec,
  markerColors,
  markerDataUri,
  markerImage,
} from './markers'

import { useBrandPalette } from '@/config/theme/brand-palette'
import { readableOn } from '@/config/theme/palette'
import { useTheme } from '@/hooks/use-theme'

export type MapMarkerProps = Pick<MarkerSpec, 'shape' | 'icon' | 'size'> & {
  state?: 'default' | 'selected' | 'hovered'
  /** The classes a cluster's bubble counts. The map writes this as its layer's own text. */
  count?: number
}

/**
 * One of the map's markers as an element: the art `markers.ts` draws, in the tenant's colours and
 * the theme's edge. ⚠ The atlas map does not render this — its layers take registered images, which
 * is what lets Mapbox cluster them — so change how a marker looks in `markerImage`, never here.
 *
 * Decorative: whatever holds it carries the name.
 */
export function MapMarker({ shape, icon, size, state = 'default', count }: MapMarkerProps) {
  const { theme } = useTheme()
  const palette = useBrandPalette()
  const selected = state !== 'default'
  const colors = useMemo(() => markerColors(palette), [palette])
  // At one device pixel per CSS pixel: the browser scales an SVG, unlike Mapbox's icon atlas.
  const image = useMemo(
    () => markerImage({ shape, icon, size, selected }, colors, theme, 1),
    [shape, icon, size, selected, colors, theme],
  )
  const { scale, opacity } =
    state === 'default' ? { scale: 1, opacity: 1 } : MARKER_HIGHLIGHT[shape][state]

  // ⚠ `flex`, not `inline-flex`: an inline box adds the line's descent under the art, which lifts a
  // pin's tip off the point it marks.
  return (
    <span
      aria-hidden
      className="relative flex w-fit items-center justify-center"
      style={{ opacity }}
    >
      <img
        alt=""
        className="block max-w-none"
        height={image.height * scale}
        src={markerDataUri(image)}
        width={image.width * scale}
      />
      {count !== undefined && (
        <span
          className="absolute text-xs font-bold"
          style={{
            color: readableOn(
              colors[selected ? MARKER_IDS.selectedCluster : MARKER_IDS.cluster].fill,
            ),
          }}
        >
          {count}
        </span>
      )}
    </span>
  )
}
