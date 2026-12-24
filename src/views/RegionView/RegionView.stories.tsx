import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { EventSlim, Region } from '@/types'

import { useMemo } from 'react'

import { SeedSearchParams } from '@/storybook'
import { eventsQuery, regionQuery, regionShapeQuery } from '@/config/api'
import { filtersFromParams } from '@/lib/shape'
import {
  EMPTY,
  EMPTY_FILTERED,
  LOADING,
  NO_ERROR,
  VIEW_META,
  ViewStory,
} from '@/views/story-harness'
import { RegionView } from '@/views/RegionView/RegionView'
import { useLocale } from '@/hooks/use-locale'
import {
  mockCityWithVenuesRegion,
  mockCountryRegion,
  mockLeafRegion,
  mockParentRegion,
} from '@/mocks/regions'
import { regionShape } from '@/mocks/region-shapes'

const meta = { component: RegionView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// Each example pairs the view's props with the query data it suspends on: RegionView keys
// on `['region', slug, locale]`. Every one renders at its region's OWN canonical path, so
// the not-found case resolves the rung a viewer at that URL would actually get.
const REGIONS = {
  country: { ...mockCountryRegion, shape: regionShape('GB', 'country') },
  // Not the visitor's own country (the stories place them in Cambridge), so the search carries
  // the location line under it: "Classes near Cambridge".
  anotherCountry: {
    ...mockCountryRegion,
    name: 'Ireland',
    countryCode: 'IE',
    center: [-8.24, 53.41],
    shape: regionShape('IE', 'country'),
  },
  // A state, outlined from its own shape where a country's outline comes from Mapbox's tiles.
  state: { ...mockParentRegion, shape: regionShape('GB', 'region', 'Cambridgeshire') },
  city: mockLeafRegion,
  cityWithCenters: mockCityWithVenuesRegion,
} satisfies Record<string, Region>

/** A days filter, so the filter button carries a badge and a pill names what emptied the list. */
const FILTERED = 'days=1,3'

// The region with nothing left to list, as when its programs have all ended. Derived rather than a
// fixture of its own, so the header still names the region the reader chose.
const emptied = (region: Region): Region => ({
  ...region,
  subregions: [],
  events: [],
  onlineEvents: [],
})

function RegionCase({
  region: base,
  state,
  surface,
}: ViewArgs & { region: Region; state: StoryFallbackArg }) {
  const { locale } = useLocale()
  const region = state === EMPTY || state === EMPTY_FILTERED ? emptied(base) : base
  // Every state seeds the URL, the unfiltered ones with nothing: the decorator's router outlives
  // the story, so a filter left behind would key the next state's read on a query nobody seeded.
  // Memoized per state, since `SeedSearchParams` re-seeds on a new object.
  const params = useMemo(
    () => new URLSearchParams(state === EMPTY_FILTERED ? FILTERED : ''),
    [state],
  )

  return (
    <ViewStory
      example={region.slug}
      path={region.path}
      seed={(client: QueryClient) => {
        client.setQueryData<Region>(regionQuery(region.slug, locale).queryKey, region)
        // The map reads a state's outline by id, apart from the page's own read.
        if (region.shape) client.setQueryData(regionShapeQuery(region.id).queryKey, region.shape)
        // Filtered, the page lists the matching classes in it, nearest its point: none here.
        if (region.center) {
          const [longitude, latitude] = region.center
          const filters = {
            ...filtersFromParams(new URLSearchParams(FILTERED)),
            region: region.slug,
          }

          client.setQueryData<EventSlim[]>(
            eventsQuery(latitude, longitude, filters, locale).queryKey,
            [],
          )
        }
      }}
      state={state}
      surface={surface}
    >
      <SeedSearchParams params={params}>
        <RegionView slug={region.slug} />
      </SeedSearchParams>
    </ViewStory>
  )
}

const regionCase = (region: Region, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: ({ surface }) => <RegionCase region={region} state={state} surface={surface} />,
})

/** A large parent whose events sit under its child regions, and the visitor's own country. */
export const Country = regionCase(REGIONS.country)

/** Not the visitor's own country, so the search carries the location line under it. */
export const AnotherCountry = regionCase(REGIONS.anotherCountry)

/** A state, outlined from its own shape where a country's outline comes from Mapbox's tiles. */
export const State = regionCase(REGIONS.state)

/** Lists only its own events, online ones inline. */
export const City = regionCase(REGIONS.city)

/** Leads with an "Online classes" roll-up over SY Center venues. */
export const CityWithCenters = regionCase(REGIONS.cityWithCenters)

/** A city with nothing left to list: a region whose programs have all ended. */
export const Empty = regionCase(REGIONS.city, EMPTY)

/** The same, with two filtered days, so the filter button carries a badge and a pill names them. */
export const EmptyFiltered = regionCase(REGIONS.city, EMPTY_FILTERED)

/**
 * A slug the region tree does not carry, from a renamed CMS slug in an old bookmark or a typo. The
 * ladder drops the failing terminal and offers the parent region by name; one more level up it
 * offers the cached IP guess.
 */
export const NotFoundPlace = regionCase(REGIONS.city, 'Not found · place')

export const Loading = regionCase(REGIONS.city, LOADING)
