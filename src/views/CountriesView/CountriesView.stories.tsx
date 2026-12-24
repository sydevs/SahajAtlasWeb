import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { ApproxLocation } from '@/lib/approx-location'
import type { RegionListItem } from '@/types'

import { LOADING, NO_ERROR, VIEW_META, ViewStory } from '@/views/story-harness'
import { CountriesView } from '@/views/CountriesView/CountriesView'
import { useApproxLocation } from '@/config/store'
import { mockApproxLocation, mockCountries } from '@/mocks/regions'

const meta = { component: CountriesView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// Where the visitor roughly is, as `/geo.js` would say: a town and its country, the country alone,
// or nothing.
const GUESSED_TOWN = mockApproxLocation
const COUNTRY_ONLY = { countryCode: mockApproxLocation.countryCode }

const countriesCase = (
  example: string,
  countries: RegionListItem[],
  location: ApproxLocation | null,
  state: StoryFallbackArg = NO_ERROR,
): Story => ({
  render: ({ surface }) => (
    <ViewStory
      example={example}
      seed={(client: QueryClient) => {
        client.setQueryData<RegionListItem[]>(['countries'], countries)
        useApproxLocation.setState({ location, dismissed: false })
      }}
      state={state}
      surface={surface}
    >
      <CountriesView />
    </ViewStory>
  ),
})

export const AllCountries = countriesCase('all', mockCountries, GUESSED_TOWN)

export const SingleCountry = countriesCase('single', mockCountries.slice(0, 1), GUESSED_TOWN)

/** The guess names a country but no town: that country leads the list, with no town to offer. */
export const CountryOnlyLocation = countriesCase('country-only', mockCountries, COUNTRY_ONLY)

/** No guess at all: no place under the field, and the countries keep their own order. */
export const NoLocation = countriesCase('no-location', mockCountries, null)

/**
 * The drawer's own chrome while the first fetch of the session is read. The root has no
 * not-found flavour: there is no slug to get wrong, so the failures it meets are the shared fetch
 * ones, on `Molecules/Fallbacks`.
 */
export const Loading = countriesCase('loading', mockCountries, GUESSED_TOWN, LOADING)
