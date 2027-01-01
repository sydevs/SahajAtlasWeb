import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { EventSlim, Locale } from '@/types'

import { useMemo } from 'react'

import { SeedSearchParams } from '@/storybook'
import {
  EMPTY,
  LOADING,
  NO_ERROR,
  VIEW_META,
  ViewStory,
  mockEventSeries,
  mockEventVariants,
} from '@/views/story-harness'
import { SearchView } from '@/views/SearchView/SearchView'
import { useLocale } from '@/hooks/use-locale'
import { eventsQuery } from '@/config/api'
import { NEARBY_KM, filtersFromParams, parseCenter } from '@/lib/shape'

const meta = { component: SearchView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// With no `?center` in the URL, as before a story's query lands, SearchView ranks from the
// view-state default (0, 0).
const DEFAULT_CENTER: [number, number] = [0, 0]

/** A previewable state: the URL query it needs, and the list that query resolves to. */
type Example = {
  /** The case's `?…` query (`''` for the bare, unparameterized search). */
  search: string
  events: EventSlim[]
}

// Reykjavík, marked as a search in Iceland. Iceland is absent from the seeded region
// tree (`mockRegionNodes`), so `countryHasPrograms` says it lists none and the empty
// state becomes the country-website offer rather than "No events found."
const ICELAND = 'q=Iceland&center=-21.9,64.1&cc=IS'

// A searched place, so the list segments at the distance boundary — the reveal cases below are
// about that boundary, and without a `?center` the whole set is one segment. `?cc` is the searched
// COUNTRY, which the boundary also reads: an event across a border is held to half the distance.

// Each carries a DISTINCT centre, not just a distinct `?q`: the reveal is session state keyed by
// `revealKey`, built from the events query key, and the store is module-global, outliving the
// harness's per-case query client — so two cases sharing a centre would open already paged.
const SEARCHED = 'q=Cambridge&center=0.12,52.21&cc=GB'
const SEARCHED_LONG = 'q=London&center=-0.13,51.51&cc=GB'
const SEARCHED_SPARSE = 'q=Dover&center=1.31,51.13&cc=GB'
const SEARCHED_REMOTE = 'q=Lerwick&center=-1.14,60.15&cc=GB'
// Cambridge again, each at a centre of its own (see above), with a day the seeded feed's one
// Cambridge class does not meet. The note under the list counts that feed (`mockGeojson`), not
// the list seeded here, so it reads the same whatever the list holds.
const SEARCHED_HIDING = 'q=Cambridge&center=0.13,52.2&cc=GB&days=3'
const SEARCHED_NO_MATCH = 'q=Cambridge&center=0.14,52.19&cc=GB&days=1'

const EXAMPLES = {
  // A searched place with a short list inside the distance boundary: every kind of card, each
  // in-person one with how far it is, the online ones last.
  results: {
    search: SEARCHED,
    events: mockEventVariants.filter((event) => (event.distance ?? 0) < NEARBY_KM),
  },
  // More matches than one page. The foot of the list carries "Show more". Because this is
  // the nearby segment, the list also presses that button for you as you reach it, so
  // scrolling pages on without a click. Nothing refetches. Every match is already here.
  paged: { search: SEARCHED_LONG, events: mockEventSeries(60) },
  // A handful nearby and a long tail past NEARBY_KM. Auto-paging stops dead at the
  // boundary and the control becomes "Show distant classes", the list's only distance
  // affordance and the one reveal that always takes a deliberate press.
  distantEvents: {
    search: SEARCHED_SPARSE,
    events: [
      ...mockEventSeries(6, { step: 12 }),
      ...mockEventSeries(40, { from: NEARBY_KM + 120, step: 40, offset: 100 }),
    ],
  },
  // Every match is past the boundary, so the nearby segment is empty and the note says only that.
  nothingNearby: {
    search: SEARCHED_REMOTE,
    events: mockEventSeries(20, { from: NEARBY_KM + 60, step: 30, offset: 300 }),
  },
  // Not the plain Empty: a search whose COUNTRY lists no programs at all, which needs `?cc=IS`
  // and so is a property of the search rather than a state of it (issue #82).
  countryWebsite: { search: ICELAND, events: [] },
  // The filters hide a class in the area: one line after the list says how many, and clears them.
  filtersHideClasses: { search: SEARCHED_HIDING, events: mockEventSeries(4, { step: 3 }) },
  // The filters emptied the list: the line, then the one removal that brings classes back and
  // Clear filters, as links.
  nothingMatches: { search: SEARCHED_NO_MATCH, events: [] },
} satisfies Record<string, Example>

// The events key SearchView reads for a given query — through the same `eventsQuery`
// factory the list itself uses, fed the `?center` and filters decoded from that query
// by the same codecs the view uses. Seed and read therefore cannot drift.
const eventsKey = (search: string, locale: Locale) => {
  const params = new URLSearchParams(search)
  const [longitude, latitude] = parseCenter(params.get('center')) ?? DEFAULT_CENTER

  return eventsQuery(latitude, longitude, filtersFromParams(params), locale).queryKey
}

function SearchCase({
  example,
  state,
  surface,
}: ViewArgs & { example: Example; state: StoryFallbackArg }) {
  const { locale } = useLocale()
  // `Empty` strips the results and leaves the query, so the header, the pills and the distance
  // boundary stay exactly as the case had them.
  const events = state === EMPTY ? [] : example.events
  // Memoized on the case, not on its query string: two cases sharing a query would share one
  // object and one seed, so whatever the first left in the URL would carry into the second.
  const params = useMemo(() => new URLSearchParams(example.search), [example])

  return (
    <ViewStory
      example={example.search}
      path="/search"
      seed={(client: QueryClient) => {
        // Seed this case's list under EVERY case's key: `SeedSearchParams` lands one render in,
        // so moving between stories re-creates the client while the previous case's URL is still
        // live, and a miss on that first render would fire a real request at the absent backend.
        for (const query of new Set(['', ...Object.values(EXAMPLES).map((e) => e.search)])) {
          client.setQueryData<EventSlim[]>(eventsKey(query, locale), events)
        }
      }}
      state={state}
      surface={surface}
    >
      <SeedSearchParams params={params}>
        <SearchView />
      </SeedSearchParams>
    </ViewStory>
  )
}

const searchCase = (example: Example, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: ({ surface }) => <SearchCase example={example} state={state} surface={surface} />,
})

/**
 * A searched place: the field holds its name, the map frames it, and the classes are listed
 * nearest first, each in-person one with how far it is and the online ones last.
 */
export const Results = searchCase(EXAMPLES.results)

/**
 * More matches than one page. The foot of the list carries "Show more", and because this is the
 * nearby segment the list presses it for you as you reach it, so scrolling pages on without a
 * click. Nothing refetches: every match is already here.
 */
export const Paged = searchCase(EXAMPLES.paged)

/**
 * A handful nearby and a long tail past NEARBY_KM. Auto-paging stops dead at the boundary and the
 * control becomes "Show distant classes", the list's only distance affordance and the one reveal
 * that always takes a deliberate press. After it, paging is explicit.
 */
export const DistantEvents = searchCase(EXAMPLES.distantEvents)

/**
 * Every match is past the boundary: a note says there is nothing nearby, naming no distance, and
 * "Show distant classes" under it is the way on.
 */
export const NothingNearby = searchCase(EXAMPLES.nothingNearby)

/** The searched country lists no programs, so the empty state is the country-website offer. */
export const CountryWebsite = searchCase(EXAMPLES.countryWebsite)

/**
 * A day is chosen and it hides a class in the area: the When button names the day, and one line
 * after the list says how many classes are hidden and clears the filters.
 */
export const FiltersHideClasses = searchCase(EXAMPLES.filtersHideClasses)

/** The filters emptied the list: the line, then the one removal that brings classes back and Clear filters. */
export const NothingMatches = searchCase(EXAMPLES.nothingMatches)

/** No results, and nothing to widen: "No events found." */
export const Empty = searchCase(EXAMPLES.results, EMPTY)

/** The drawer's own chrome while the list is still being read. */
export const Loading = searchCase(EXAMPLES.results, LOADING)
