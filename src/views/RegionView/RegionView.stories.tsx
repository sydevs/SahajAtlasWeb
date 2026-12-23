import type { Story, StoryDefault } from '@ladle/react'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg } from '@/views/story-harness'
import type { EventSlim, Region } from '@/types'

import { useMemo } from 'react'

import { SeedSearchParams } from '@/components/ladle'
import { eventsQuery, regionQuery } from '@/config/api'
import { filtersFromParams } from '@/lib/shape'
import { EMPTY, EMPTY_FILTERED, NO_ERROR, ViewStory, stateControl } from '@/views/story-harness'
import { RegionView } from '@/views/RegionView/RegionView'
import { useLocale } from '@/hooks/use-locale'
import {
  mockCityWithVenuesRegion,
  mockCountryRegion,
  mockLeafRegion,
  mockParentRegion,
} from '@/mocks/regions'
import { regionShape } from '@/mocks/region-shapes'

export default { title: 'Views' } satisfies StoryDefault

// Each example pairs the view's props with the query data it suspends on: RegionView keys
// on `['region', slug, locale]`. Every one renders at its region's OWN canonical path, so
// the State control's dead-link case resolves the rung a viewer at that URL would actually
// get — see the story doc.
const EXAMPLES: Record<string, Region> = {
  Country: { ...mockCountryRegion, shape: regionShape('GB', 'country') },
  // Not the visitor's own country (the stories place them in Cambridge), so the search carries
  // the location line under it: "Classes near Cambridge".
  'Another country': {
    ...mockCountryRegion,
    name: 'Ireland',
    countryCode: 'IE',
    center: [-8.24, 53.41],
    shape: regionShape('IE', 'country'),
  },
  // A state, outlined from its own shape where a country's outline comes from Mapbox's tiles.
  Region: { ...mockParentRegion, shape: regionShape('GB', 'region', 'Cambridgeshire') },
  City: mockLeafRegion,
  'City with Centers': mockCityWithVenuesRegion,
}

type ExampleKey = keyof typeof EXAMPLES

/** A days filter, so the filter button carries a badge and a pill names what emptied the list. */
const FILTERED = 'days=1,3'

/** Whatever region is selected, with nothing left to list — a region whose programs have
 *  all ended. This is derived, not a fixture of its own, so `Empty` is a state ANY example
 *  can appear in, and the header still names the region the reader chose. */
const emptied = (region: Region): Region => ({
  ...region,
  subregions: [],
  events: [],
  onlineEvents: [],
})

/**
 * RegionView — the drawer screen for a region at any level. "Country" is a large parent whose events
 * sit under its child regions, and is the visitor's own, so its search carries no location line,
 * which "Another country" shows. "City" lists only its own events, online ones inline; "City with
 * Centers" leads with an "Online classes" roll-up over SY Center venues; "Region" is a state.
 *
 * `Empty` empties whichever region is selected — a state of a region, not a region of its own — and
 * `Empty · filtered` adds two filtered days. Each case renders at its own `region.path`, so "Not
 * found · place" drops the failing terminal and offers the parent region by name, or, above the top
 * rung, the cached IP guess. `Empty` and not-found render one `FallbackPanel`, a row apart (#89).
 */
export const Default: Story<{ example: ExampleKey; state: StoryFallbackArg }> = ({
  example,
  state,
}) => {
  const { locale } = useLocale()
  const base = EXAMPLES[example] ?? EXAMPLES.Country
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
      example={example}
      path={region.path}
      seed={(client: QueryClient) => {
        client.setQueryData<Region>(regionQuery(region.slug, locale).queryKey, region)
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
    >
      <SeedSearchParams params={params}>
        <RegionView slug={region.slug} />
      </SeedSearchParams>
    </ViewStory>
  )
}

Default.storyName = 'Region'
Default.args = { example: 'Country', state: NO_ERROR }
Default.argTypes = {
  example: {
    name: 'Example',
    options: Object.keys(EXAMPLES),
    control: { type: 'radio' },
    defaultValue: 'Country',
  },
  // A slug the region tree does not carry — a renamed CMS slug in an old bookmark, or a
  // typo. The one dead link this view's routes can produce.
  state: stateControl(EMPTY, EMPTY_FILTERED, 'Not found · place'),
}
