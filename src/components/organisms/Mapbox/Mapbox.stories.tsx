import type { Story, StoryDefault } from '@ladle/react'

import { useState } from 'react'
import { MapProvider } from 'react-map-gl/mapbox'

import { StoryWrapper, StorySection } from '../../ladle'

import { Mapbox } from './Map'
import { MapSearch } from './MapSearch'

import { FilterMenus } from '@/components/organisms/FilterMenus'
import { Alert } from '@/components/atoms/Alert'

export default { title: 'Organisms' } satisfies StoryDefault

// Both surfaces are thin skins over Mapbox GL. The map itself and the
// geocoder search box are Mapbox services. They need VITE_MAPBOX_ACCESSTOKEN,
// and the map also needs live GeoJSON from the Atlas API. So coverage here
// is intentionally light: it renders the real thing when a token is present,
// otherwise a "needs token" notice.
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

const NeedsToken = ({ what }: { what: string }) => (
  <div className="max-w-md rounded-lg border border-gray-6 p-4 text-sm text-gray-11">
    Set <code>VITE_MAPBOX_ACCESSTOKEN</code> in <code>.env.local</code> to preview the {what}.
  </div>
)

// Toscana's stored box, which reaches past the region to villages near Bologna.
const TOSCANA = {
  name: 'Toscana',
  bounds: [9.686, 42.237, 12.372, 44.473] as [number, number, number, number],
}

// A place page's search. "Venezia" finds one row in the box and the world's under a band;
// "Milano" finds none there, so the band heads the whole list; "Firenze" stays in the place.
const PlaceSearch = () => {
  const [text, setText] = useState('')

  return <MapSearch value={text} within={TOSCANA} onChange={setText} onSelect={() => {}} />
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
      description="The Mapbox geocoder search box used to recenter the map."
      title="Search"
    >
      {hasToken ? (
        <MapProvider>
          <div className="max-w-md">
            <MapSearch value="" onChange={() => {}} onSelect={() => {}} />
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
            <PlaceSearch />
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
