import type { FeatureCollection } from 'geojson'

import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/mapbox'

import { COARSE_COUNTRIES, COUNTRY_TILESET, focusLayers } from './layers'

import { regionShapeQuery } from '@/config/api'
import { useViewState } from '@/config/store'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { useTheme } from '@/hooks/use-theme'
import { outsideOf } from '@/lib/region-shape'

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

/**
 * The outline round the country or state a page framed (`MapFocus`), and the fade over the rest.
 * A state's geometry is read from `regionShapeQuery` rather than carried on the focus, which every
 * camera snapshot copies.
 *
 * ⚠ **Always mounted, before the ring and the markers in `Mapbox.tsx`**, every layer hidden when
 * nothing is focused: a layer added later draws over every pin, and a `beforeId` naming the pins'
 * layer fails while that layer has not been added yet. A hidden layer loads no tiles.
 */
export function RegionFocusLayers({ worldview }: { worldview: string }) {
  const focus = useViewState((s) => s.focus)
  const palette = useBrandPalette()
  const { theme } = useTheme()
  const id = focus?.level === 'region' ? focus.id : null
  // The page that framed this state has already started the read, so this joins it; a `null` id
  // keys an entry of its own, which nothing fetches.
  const { data } = useQuery({ ...regionShapeQuery(id as number), enabled: id !== null })
  const shape = data ?? null
  const countryCode = focus?.level === 'country' ? focus.countryCode : null
  const layers = useMemo(
    () => focusLayers(palette, theme, worldview, { countryCode, shape: !!shape }),
    [palette, theme, worldview, countryCode, shape],
  )
  const mask = useMemo(() => (shape ? outsideOf(shape) : EMPTY), [shape])
  const own = useMemo(
    () => (shape ? { type: 'Feature' as const, properties: {}, geometry: shape } : EMPTY),
    [shape],
  )

  return (
    <>
      <Layer {...layers.country.water} />
      <Source id="focus-countries" type="vector" url={COUNTRY_TILESET}>
        <Layer {...layers.country.wash} />
        <Layer {...layers.country.outline} />
      </Source>
      <Source id="focus-countries-coarse" type="vector" {...COARSE_COUNTRIES}>
        <Layer {...layers.country.coarseOutline} />
      </Source>
      <Source data={mask} id="focus-mask" type="geojson">
        <Layer {...layers.region.wash} />
      </Source>
      <Source data={own} id="focus-shape" type="geojson">
        <Layer {...layers.region.outline} />
      </Source>
    </>
  )
}
