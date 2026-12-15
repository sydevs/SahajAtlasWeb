import type { Story, StoryDefault } from '@ladle/react'
import type { SearchArea } from '@/types'

import { type ReactNode, useState } from 'react'
import { MapProvider } from 'react-map-gl/mapbox'

import {
  NeedsToken,
  StoryGrid,
  StoryGridBody,
  StoryGridCell,
  StoryGridHeader,
  StoryGridHeaderCell,
  StoryGridHeaderRow,
  StoryGridRow,
  StorySection,
  StoryWrapper,
} from '../../ladle'

import { Mapbox } from './Map'
import { MapSearch } from './MapSearch'
import {
  type SymbolLayerProps,
  clusterLayer,
  hoveredAreaLayer,
  hoveredPinLayer,
  selectedAreaLayer,
  selectedPinLayer,
} from './layers'
import {
  BASEMAP_SURFACES,
  MARKER_IDS,
  markerColors,
  markerDataUri,
  markerImages,
  movablePin,
} from './markers'

import { FilterMenus } from '@/components/organisms/FilterMenus'
import { Alert } from '@/components/atoms/Alert'
import { useBrandPalette } from '@/config/theme/brand-palette'
import { useTheme } from '@/hooks/use-theme'

export default { title: 'Organisms' } satisfies StoryDefault

// Both surfaces are thin skins over Mapbox GL. The map itself and the
// geocoder search box are Mapbox services. They need VITE_MAPBOX_ACCESSTOKEN,
// and the map also needs live GeoJSON from the Atlas API. So coverage here
// is intentionally light: it renders the real thing when a token is present,
// otherwise a "needs token" notice.
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

// Toscana's stored box, which reaches past the region to villages near Bologna.
const TOSCANA: SearchArea = { name: 'Toscana', bounds: [9.686, 42.237, 12.372, 44.473] }

type MarkerId = (typeof MARKER_IDS)[keyof typeof MARKER_IDS]

const MARKERS: {
  name: string
  is: string
  image: MarkerId
  /** The highlight's art, and the layers that draw it. A cluster is never highlighted. */
  highlight?: { image: MarkerId; selected: SymbolLayerProps; hovered: SymbolLayerProps }
}[] = [
  {
    name: 'Pin',
    is: 'One class, at its venue',
    image: MARKER_IDS.pin,
    highlight: {
      image: MARKER_IDS.selectedPin,
      selected: selectedPinLayer,
      hovered: hoveredPinLayer,
    },
  },
  {
    name: 'Cluster',
    is: 'Several classes, counted',
    image: MARKER_IDS.cluster,
  },
  {
    name: 'Area marker: online',
    is: "A place's online classes",
    image: MARKER_IDS.onlineArea,
    highlight: {
      image: MARKER_IDS.selectedOnlineArea,
      selected: selectedAreaLayer,
      hovered: hoveredAreaLayer,
    },
  },
  {
    name: 'Area marker: approximate',
    is: 'A class with no exact place',
    image: MARKER_IDS.approximateArea,
    highlight: {
      image: MARKER_IDS.selectedApproximateArea,
      selected: selectedAreaLayer,
      hovered: hoveredAreaLayer,
    },
  },
]

// Each mark's own art, at the size and opacity its layer draws it, over the basemap's land. Needs
// no token, so the library shows these wherever it is built.
const Markers = () => {
  const { theme } = useTheme()
  const palette = useBrandPalette()
  const colors = markerColors(palette)
  const images = markerImages(colors, theme, 1)
  const movable = movablePin(colors, theme)
  const count = clusterLayer(palette)

  const art = (id: MarkerId, layer?: SymbolLayerProps) => {
    const image = images.get(id)!
    const scale = Number(layer?.layout?.['icon-size'] ?? 1)

    return (
      <img
        alt=""
        height={image.height * scale}
        src={markerDataUri(image)}
        style={{ opacity: Number(layer?.paint?.['icon-opacity'] ?? 1) }}
        width={image.width * scale}
      />
    )
  }
  const onLand = (mark: ReactNode) => (
    <div
      className="relative flex size-20 items-center justify-center rounded-lg"
      style={{ background: BASEMAP_SURFACES[theme].land }}
    >
      {mark}
    </div>
  )
  const label = (name: string, is: string) => (
    <div className="w-48 text-start">
      <div className="text-foreground">{name}</div>
      <div className="font-normal">{is}</div>
    </div>
  )

  return (
    <StoryGrid>
      <StoryGridHeader>
        <StoryGridHeaderRow>
          <StoryGridHeaderCell />
          <StoryGridHeaderCell size="secondary">Default</StoryGridHeaderCell>
          <StoryGridHeaderCell size="secondary">Selected</StoryGridHeaderCell>
          <StoryGridHeaderCell size="secondary">Hovered</StoryGridHeaderCell>
        </StoryGridHeaderRow>
      </StoryGridHeader>
      <StoryGridBody>
        {MARKERS.map(({ name, is, image, highlight }) => (
          <StoryGridRow key={name}>
            <StoryGridCell isLabel>{label(name, is)}</StoryGridCell>
            <StoryGridCell>
              {onLand(
                <>
                  {art(image)}
                  {image === MARKER_IDS.cluster && (
                    <span
                      className="absolute text-xs font-bold"
                      style={{ color: String(count.paint?.['text-color' as never]) }}
                    >
                      12
                    </span>
                  )}
                </>,
              )}
            </StoryGridCell>
            <StoryGridCell>
              {highlight && onLand(art(highlight.image, highlight.selected))}
            </StoryGridCell>
            <StoryGridCell>
              {highlight && onLand(art(highlight.image, highlight.hovered))}
            </StoryGridCell>
          </StoryGridRow>
        ))}
        <StoryGridRow>
          <StoryGridCell isLabel>
            {label('Movable pin', 'The venue being placed, in Pin Map')}
          </StoryGridCell>
          <StoryGridCell />
          <StoryGridCell>
            {onLand(
              <img
                alt=""
                height={movable.height}
                src={markerDataUri(movable)}
                width={movable.width}
              />,
            )}
          </StoryGridCell>
          <StoryGridCell />
        </StoryGridRow>
      </StoryGridBody>
    </StoryGrid>
  )
}

// One mount for both sections: the field is only itself once it can be typed in, and a place is
// the one thing that differs between them.
const Search = ({ within }: { within?: SearchArea }) => {
  const [text, setText] = useState('')

  return <MapSearch value={text} within={within} onChange={setText} onSelect={() => {}} />
}

/**
 * Mapbox is the app's map surfaces: the full interactive map (clustered
 * event points, selection, camera), and the geocoder search box that
 * recenters it. Both are powered by Mapbox GL and `@mapbox/search-js-react`,
 * so they need a token and live data. This story stays light.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <Alert
      color="secondary"
      description="These surfaces wrap Mapbox GL and the Mapbox geocoder — the tiles, map styles, and search results all come from Mapbox, not the Atlas design system."
      title="Sourced from Mapbox"
      variant="flat"
    />

    <StorySection
      description="Every mark the map draws, by the name the code uses. Selected and hovered are the state of one listing; a selected area marker also draws its ring, on the live map below."
      title="Markers"
    >
      <Markers />
    </StorySection>

    <StorySection
      description="The Mapbox geocoder search box used to recenter the map."
      title="Search"
    >
      {hasToken ? (
        <MapProvider>
          <div className="max-w-md">
            <Search />
          </div>
        </MapProvider>
      ) : (
        <NeedsToken what="geocoder" />
      )}
    </StorySection>

    <StorySection
      description="On a place's page: a few rows from the place, then the world's under a band naming it. Try Venezia, Milano and Firenze."
      title="Search in a place"
    >
      {hasToken ? (
        <MapProvider>
          <div className="max-w-md pb-[360px]">
            <Search within={TOSCANA} />
          </div>
        </MapProvider>
      ) : (
        <NeedsToken what="geocoder" />
      )}
    </StorySection>

    <StorySection
      description="The full interactive map — clustered event points, selection, camera."
      title="Map"
    >
      {hasToken ? (
        <div className="h-[70vh] w-full">
          <MapProvider>
            <Mapbox controls={<FilterMenus variant="floating" />} />
          </MapProvider>
        </div>
      ) : (
        <NeedsToken what="live map" />
      )}
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'Mapbox'
