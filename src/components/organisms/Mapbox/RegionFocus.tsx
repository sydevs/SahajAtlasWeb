import type { FeatureCollection } from 'geojson'
import type { RegionFocus } from '@/hooks/use-region-focus'

import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/mapbox'
import { useShallow } from 'zustand/react/shallow'

import { COUNTRY_TILESET, focusLayers, focusWaterLayer } from './layers'

import { useBrandPalette } from '@/config/theme/brand-palette'
import { useTheme } from '@/hooks/use-theme'
import { outsideOf, useRegionFocusOptions, useRegionShape } from '@/hooks/use-region-focus'

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

/**
 * The region-focus prototype's map layers: the place's outline, its tint and the wash outside it.
 *
 * ⚠ **Always mounted, before the ring and the markers in `Map.tsx`**, every layer hidden when off:
 * a layer added later draws over every pin, and a `beforeId` naming the pins' layer fails while
 * that layer has not been added yet. A hidden layer loads no tiles.
 */
export function RegionFocusLayers({
  focus,
  worldview,
}: {
  focus: RegionFocus | null
  worldview: string
}) {
  const palette = useBrandPalette()
  const { theme } = useTheme()
  const { highlight, outside, countryShapes } = useRegionFocusOptions(
    useShallow((s) => ({
      highlight: s.highlight,
      outside: s.outside,
      countryShapes: s.countryShapes,
    })),
  )
  const anything = highlight !== 'none' || outside !== 'normal'
  const fromTiles = focus?.level === 'country' && countryShapes === 'mapbox'
  const shape = useRegionShape(focus, anything && !!focus && !fromTiles)
  const mask = useMemo(() => (shape && !fromTiles ? outsideOf(shape) : EMPTY), [shape, fromTiles])
  const iso = fromTiles ? focus.countryCode : null

  const tiles = useMemo(
    () =>
      focusLayers(
        palette,
        theme,
        { highlight, outside },
        { kind: 'tiles', iso, worldview },
        anything && !!iso,
      ),
    [palette, theme, highlight, outside, iso, worldview, anything],
  )
  const water = useMemo(
    () => focusWaterLayer(theme, { highlight, outside }, anything && !!iso),
    [theme, highlight, outside, anything, iso],
  )
  const own = useMemo(
    () =>
      focusLayers(palette, theme, { highlight, outside }, { kind: 'shape' }, anything && !!shape),
    [palette, theme, highlight, outside, anything, shape],
  )

  return (
    <>
      <Layer {...water} />
      <Source id="focus-tiles" type="vector" url={COUNTRY_TILESET}>
        <Layer {...tiles.wash} />
        <Layer {...tiles.fill} />
        <Layer {...tiles.glow} />
        <Layer {...tiles.outline} />
      </Source>
      <Source data={mask} id="focus-mask" type="geojson">
        <Layer {...own.wash} />
      </Source>
      <Source data={shape && !fromTiles ? shape : EMPTY} id="focus-shape" type="geojson">
        <Layer {...own.fill} />
        <Layer {...own.glow} />
        <Layer {...own.outline} />
      </Source>
    </>
  )
}
