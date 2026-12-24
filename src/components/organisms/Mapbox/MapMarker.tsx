import { useMemo } from 'react'

import {
  MARKER_HIGHLIGHT,
  type MarkerSpec,
  markerColors,
  markerDataUri,
  markerImage,
} from './markers'

import { useBrandPalette } from '@/config/theme/brand-palette'
import { readableOn } from '@/config/theme/palette'
import { useTheme } from '@/hooks/use-theme'

export type MapMarkerProps = MarkerSpec & {
  /** Draws it as the map does the marker whose list row is hovered. */
  hovered?: boolean
  /** The classes a cluster's bubble counts. */
  count?: number
}

/**
 * One of the map's markers as an element: the art `markers.ts` draws, in the tenant's colours and
 * the theme's edge. ⚠ The atlas map does not render this — its layers take registered images, which
 * is what lets Mapbox cluster them — so change how a marker looks in `markerImage`, never here.
 *
 * Decorative: whatever holds it carries the name. Use it to show a marker outside the map, as in a
 * legend or a design page. A `pin` has its tip on the point it marks, a `bubble` is centred on it;
 * `contrast` marks a selected or hovered marker, `primary` is the tenant's own colour.
 */
export function MapMarker({
  shape,
  icon,
  color = 'primary',
  size,
  hovered = false,
  count,
}: MapMarkerProps) {
  const { theme } = useTheme()
  const palette = useBrandPalette()
  const colors = useMemo(() => markerColors(palette), [palette])
  // At one device pixel per CSS pixel: the browser scales an SVG, unlike Mapbox's icon atlas.
  const image = useMemo(
    () => markerImage({ shape, icon, color, size }, colors, theme, 1),
    [shape, icon, color, size, colors, theme],
  )
  const { scale, opacity } = hovered ? MARKER_HIGHLIGHT[shape].hovered : { scale: 1, opacity: 1 }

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
          style={{ color: readableOn(colors[color][shape].fill) }}
        >
          {count}
        </span>
      )}
    </span>
  )
}
