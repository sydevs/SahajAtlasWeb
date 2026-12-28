import type { Meta, StoryObj } from '@storybook/react-vite'
import type { SearchFiltersProps } from '@/components/organisms/SearchFilters/SearchFilters'
import type { Geojson } from '@/types'

import { DateTime } from 'luxon'
import { useArgs } from 'storybook/preview-api'

import { SearchFilters } from '@/components/organisms/SearchFilters'
import { mockEventSlim, WEEKDAY_CODES } from '@/mocks/events'
import { DEFAULT_FILTERS, type EventFilters, facetCounts, scopeFacets } from '@/lib/shape'

const ZONE = 'Europe/London'

type Feed = Geojson['features'][number]['properties']

// A feed with something behind every question, so each option has a number worth reading:
// [format, languages, cadence, ISO weekday, hour].
const CLASSES: [
  Feed['eventType'],
  string[],
  'DAILY' | 'WEEKLY' | 'MONTHLY' | null,
  number,
  number,
][] = [
  ['online', ['en'], 'WEEKLY', 2, 19],
  ['online', ['fr'], 'WEEKLY', 4, 18],
  ['online', ['en', 'fr'], 'WEEKLY', 2, 20],
  ['online', ['hi'], 'DAILY', 1, 7],
  ['offline', ['en'], 'WEEKLY', 2, 19],
  ['offline', ['en'], 'WEEKLY', 6, 10],
  ['offline', ['fr'], 'MONTHLY', 4, 18],
  ['offline', ['de'], 'WEEKLY', 3, 14],
  ['offline', ['en'], null, 7, 11],
  ['offline', ['hi', 'en'], 'WEEKLY', 5, 9],
]

const scope: Feed[] = CLASSES.map(
  ([eventType, languages, recurrenceType, weekday, hour], index) => {
    // An online class is told in the reader's own zone and an in-person one in its venue's, so
    // each hour is set in the zone it is read in and the answers hold wherever this is opened.
    const now = eventType === 'online' ? DateTime.now() : DateTime.now().setZone(ZONE)
    const today = now.startOf('day')
    // The first time that weekday comes round, from tomorrow.
    const next = today.plus({ days: ((weekday - today.weekday + 6) % 7) + 1 }).set({ hour })

    return {
      id: 200 + index,
      eventType,
      languages,
      address: mockEventSlim.address,
      region: mockEventSlim.region,
      webPath: `/united-kingdom/cambridge/${200 + index}`,
      schedule: {
        firstDate: next.minus({ weeks: 8 }).toJSDate(),
        firstDate_tz: ZONE,
        endTime: next.plus({ minutes: 90 }).toFormat('HH:mm'),
        recurrenceType,
        interval: 1,
        weekdays: [WEEKDAY_CODES[weekday - 1]],
        upcomingDates: [next.toJSDate(), next.plus({ weeks: 1 }).toJSDate()],
      },
    }
  },
)

const { relevance } = scopeFacets(scope)

const countsFor = (filters: EventFilters) => ({ counts: facetCounts(scope, filters), relevance })

const meta = {
  component: SearchFilters,
  args: { value: DEFAULT_FILTERS },
  // The panel's own width, as the filter drawer gives it: centred, the form shrinks to its
  // widest label and the seven weekday pills fall under the tap floor.
  parameters: { layout: 'padded' },
  // The form is fully controlled: each answer goes back to the `value` control, and a story that
  // counts classes recounts them for it, as the form's owner does.
  render: function Render(args) {
    const [, updateArgs] = useArgs<SearchFiltersProps>()

    return (
      <div className="max-w-sm">
        <SearchFilters
          {...args}
          onChange={(value) =>
            updateArgs({ value, ...(args.facets && { facets: countsFor(value) }) })
          }
        />
      </div>
    )
  },
} satisfies Meta<typeof SearchFilters>

export default meta

type Story = StoryObj<Omit<SearchFiltersProps, 'onChange'>>

/**
 * Before the feed loads: every question but Class language, with no numbers. Frequency and Dates
 * sit under More filters.
 */
export const Default: Story = {}

/**
 * With the feed: each option shows how many classes it leaves, an option that leaves none is
 * disabled unless selected, and a question that cannot narrow this scope is not asked.
 */
export const WithCounts: Story = { args: { facets: countsFor(DEFAULT_FILTERS) } }

// Answers the feed above still has classes for: two online weekly evenings, in English and French.
const EVERYTHING: EventFilters = {
  ...DEFAULT_FILTERS,
  format: 'online',
  daysOfWeek: [2, 4],
  timeOfDay: ['evening'],
  languages: ['en', 'fr'],
  cadence: 'WEEKLY',
  dateRange: {
    start: DateTime.now().toISODate(),
    end: DateTime.now().plus({ months: 1 }).toISODate(),
  },
}

/**
 * Every question answered, with classes left under each answer. A chosen option is filled; a field
 * that holds its answer as a value, as each date bound does, is tinted so it still reads as set.
 * The filters' own field supplies that tint (`FilterQuestion`'s `Highlight`); no input takes it as
 * a prop.
 */
export const EverythingAnswered: Story = {
  args: { value: EVERYTHING, facets: countsFor(EVERYTHING) },
}
