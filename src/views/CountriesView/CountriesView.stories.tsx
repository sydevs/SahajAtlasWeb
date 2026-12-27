import type { Story, StoryDefault } from '@ladle/react'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg } from '@/views/story-harness'
import type { RegionListItem } from '@/types'

import { NO_ERROR, ViewStory, stateControl } from '@/views/story-harness'
import { countriesQuery } from '@/config/api'
import { activeLocale } from '@/config/api/client'
import { CountriesView } from '@/views/CountriesView/CountriesView'
import { useApproxLocation } from '@/config/store'
import { mockApproxLocation, mockCountries } from '@/mocks/regions'

export default { title: 'Views' } satisfies StoryDefault

const EXAMPLES = {
  'All countries': mockCountries,
  'Single country': mockCountries.slice(0, 1),
} as const

type ExampleKey = keyof typeof EXAMPLES

// Where the visitor roughly is, as `/geo.js` would say: a town and its country, the country alone,
// or nothing.
const LOCATIONS = {
  'Guessed town': mockApproxLocation,
  'Country only': { countryCode: mockApproxLocation.countryCode },
  None: null,
} as const

type LocationKey = keyof typeof LOCATIONS

/**
 * CountriesView — the root screen. Its title and filter, the place search with the guessed town
 * under it ("Classes near Cambridge"; "Find my location" opens under the empty field), an "Online
 * classes" entry with its count read from the feed, then the global country list, the visitor's
 * own country first and the rest busiest first.
 *
 * The State control carries no not-found flavour: there is no slug to get wrong at the root, so no
 * dead link reaches it, and what a viewer meets is the first fetch of the session failing. The
 * drawer stack IS mounted here, unlike the app-level fallback, so it renders in the root's own
 * chrome — geocoder, filters, collapse — the panel top-left, where the country list would have been.
 */
export const Default: Story<{
  example: ExampleKey
  location: LocationKey
  state: StoryFallbackArg
}> = ({ example, location, state }) => (
  <ViewStory
    example={`${example}·${location}`}
    seed={(client: QueryClient) => {
      client.setQueryData<RegionListItem[]>(
        countriesQuery(activeLocale()).queryKey,
        EXAMPLES[example] ?? [],
      )
      useApproxLocation.setState({ location: LOCATIONS[location] ?? null, dismissed: false })
    }}
    state={state}
  >
    <CountriesView />
  </ViewStory>
)

Default.storyName = 'Countries'
Default.args = { example: 'All countries', location: 'Guessed town', state: NO_ERROR }
Default.argTypes = {
  example: {
    name: 'Example',
    options: Object.keys(EXAMPLES),
    control: { type: 'radio' },
    defaultValue: 'All countries',
  },
  location: {
    name: 'Location',
    options: Object.keys(LOCATIONS),
    control: { type: 'radio' },
    defaultValue: 'Guessed town',
  },
  state: stateControl(),
}
