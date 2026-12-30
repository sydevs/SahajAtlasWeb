import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { ApproxLocation } from '@/lib/approx-location'
import type { EventSlim, RegionListItem } from '@/types'

import { SeedSearchParams } from '@/storybook'
import { LOADING, NO_ERROR, VIEW_META, ViewStory, mockEventVariants } from '@/views/story-harness'
import { countriesQuery } from '@/config/api'
import { activeLocale } from '@/config/api/client'
import { CountriesView } from '@/views/CountriesView/CountriesView'
import { useLocale } from '@/hooks/use-locale'
import { eventsQuery } from '@/config/api'
import { useApproxLocation } from '@/config/store'
import { filtersFromParams } from '@/lib/shape'
import { mockApproxLocation, mockCountries } from '@/mocks/regions'

const meta = { component: CountriesView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// Where the visitor roughly is, as `/geo.js` would say: a town and its country, the country alone,
// or nothing.
const GUESSED_TOWN = mockApproxLocation
const COUNTRY_ONLY = { countryCode: mockApproxLocation.countryCode }

/** The world list narrowed to online classes, as the "Online classes" entry opens it. */
const ONLINE = new URLSearchParams('format=online')
const UNANSWERED = new URLSearchParams()

const onlineClasses = mockEventVariants.map((event) => ({
  ...event,
  eventType: 'online' as const,
  distance: undefined,
}))

function CountriesCase({
  location,
  state,
  online,
  surface,
}: ViewArgs & { location: ApproxLocation | null; state: StoryFallbackArg; online: boolean }) {
  const { locale } = useLocale()

  return (
    <ViewStory
      example={`${JSON.stringify(location)}·${online}`}
      seed={(client: QueryClient) => {
        client.setQueryData<RegionListItem[]>(
          countriesQuery(activeLocale()).queryKey,
          mockCountries,
        )
        client.setQueryData<number>(['online-count'], onlineClasses.length)
        useApproxLocation.setState({ location, dismissed: false })

        // Narrowed, the list is the matching classes, ranked from the visitor's own town.
        const [longitude, latitude] = location?.place?.center ?? [0, 0]

        client.setQueryData<EventSlim[]>(
          eventsQuery(latitude, longitude, filtersFromParams(ONLINE), locale).queryKey,
          onlineClasses,
        )
      }}
      state={state}
      surface={surface}
    >
      {/* Every case seeds the URL: the decorator's router outlives the story, and a filter left
          behind would turn the countries into a list nobody seeded. */}
      <SeedSearchParams params={online ? ONLINE : UNANSWERED}>
        <CountriesView />
      </SeedSearchParams>
    </ViewStory>
  )
}

const countriesCase = (
  location: ApproxLocation | null,
  { state = NO_ERROR, online = false }: { state?: StoryFallbackArg; online?: boolean } = {},
): Story => ({
  render: ({ surface }) => (
    <CountriesCase location={location} online={online} state={state} surface={surface} />
  ),
})

/**
 * The root: the place search with the guessed town under it, the "Online classes" entry, then
 * every country, the visitor's own first and the rest by size.
 */
export const AllCountries = countriesCase(GUESSED_TOWN)

/** The guess names a country but no town: that country leads the list, with no town to offer. */
export const CountryOnlyLocation = countriesCase(COUNTRY_ONLY)

/** No guess at all: no place under the field, and the countries keep their own order. */
export const NoLocation = countriesCase(null)

/**
 * The world list narrowed to online classes (`/?format=online`), where the "Online classes" entry
 * leads: the countries give way to the matching classes, and the page heading names them.
 */
export const OnlineClasses = countriesCase(GUESSED_TOWN, { online: true })

/**
 * The drawer's own chrome while the first fetch of the session is read. The root has no
 * not-found flavour: there is no slug to get wrong, so the failures it meets are the shared fetch
 * ones, on `Organisms/Fallbacks`.
 */
export const Loading = countriesCase(GUESSED_TOWN, { state: LOADING })
