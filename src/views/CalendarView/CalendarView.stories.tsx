import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { CalendarSourceEvent } from '@/lib/shape'

import { useMemo } from 'react'
import { DateTime } from 'luxon'

import { SeedSearchParams } from '@/storybook'
import { LOADING, NO_ERROR, VIEW_META, ViewStory } from '@/views/story-harness'
import { CalendarView } from '@/views/CalendarView/CalendarView'
import { useLocale } from '@/hooks/use-locale'
import { DEFAULT_FILTERS, filtersKey, filtersToParams } from '@/lib/shape'

const meta = { component: CalendarView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// The zone the physical classes are authored in — they carry their own IANA zone. The online
// one is authored in UTC. Its `firstDate_tz` is null, which the expansion reads as UTC.
const EVENT_ZONE = 'Europe/London'

// An occurrence `dayOffset` days from now at `hh:mm` in `zone`, anchored to render time so it
// lands inside the calendar's today-anchored window. Built in the event's OWN zone, not
// machine-local: the wall-clock start is exactly `hh:mm`, so the event-local `endTime` lands the
// same day whatever zone the dev machine is in.
const at = (dayOffset: number, hour: number, minute: number, zone: string): Date =>
  DateTime.now()
    .setZone(zone)
    .plus({ days: dayOffset })
    .set({ hour, minute, second: 0, millisecond: 0 })
    .toJSDate()

const pad = (n: number) => String(n).padStart(2, '0')

// A weekly class at hh:mm in `city` (its region and its address's town), running an hour, in
// person unless `online`. Occurrences repeat weekly so the grid fills out, all single-day and
// timed, as the real feed is.
const weekly = (
  id: number,
  title: string,
  city: string,
  dayOffset: number,
  hour: number,
  minute = 0,
  online = false,
): CalendarSourceEvent => {
  // An online class reads in the viewer's zone (a null tz is read as UTC), an in-person one in
  // its own, and each occurrence is authored in that zone.
  const zone = online ? 'utc' : EVENT_ZONE

  return {
    id,
    title,
    path: `/${id}`,
    eventType: online ? 'online' : 'offline',
    region: { name: online ? 'United Kingdom' : city },
    address: online ? null : { city },
    schedule: {
      firstDate: at(dayOffset, hour, minute, zone),
      firstDate_tz: online ? null : EVENT_ZONE,
      endTime: `${pad((hour + 1) % 24)}:${pad(minute)}`,
      recurrenceType: 'WEEKLY',
      upcomingDates: [0, 7, 14, 21].map((week) => at(dayOffset + week, hour, minute, zone)),
    },
  }
}

// The cases a calendar has to draw, a week of them repeating: a busy day mixing online and in
// person (more than three dots, more than a desktop box holds), a day with one of each, a lone
// online class, a town typed in capitals, a quiet day, and a one-off workshop. Online classes are
// authored near noon UTC, so they stay on one day across a reviewer's zone.
const mockCalendarEvents = (): CalendarSourceEvent[] => [
  weekly(1, 'Evening Meditation', 'Bath', 0, 20, 0),
  weekly(2, 'Morning Meditation', 'Harrow', 1, 9, 30),
  weekly(3, 'Introduction to Meditation', 'Slough', 1, 11, 0),
  weekly(4, 'Online Lunchtime Meditation', 'Online', 1, 12, 0, true),
  weekly(5, 'Evening Meditation', 'Sheffield', 1, 18, 30),
  weekly(6, 'Meditation for Beginners', 'Leeds', 1, 19, 30),
  weekly(7, 'Online Meditation', 'Online', 2, 12, 30, true),
  weekly(8, 'Evening Meditation', 'Edinburgh', 2, 19, 0),
  weekly(9, 'Online Morning Meditation', 'Online', 3, 11, 0, true),
  weekly(10, 'Meditation Evening', 'HARROGATE', 4, 19, 0),
  weekly(11, 'Morning Meditation', 'Brighton', 5, 10, 0),
  weekly(12, 'Afternoon Meditation', 'Oxford', 5, 14, 0),
  weekly(13, 'Evening Meditation', 'Bristol', 5, 19, 0),
  {
    id: 14,
    title: 'Weekend Meditation Workshop',
    path: '/14',
    eventType: 'offline',
    region: { name: 'Cambridge' },
    address: { city: 'Cambridge' },
    schedule: {
      firstDate: at(6, 14, 0, EVENT_ZONE),
      firstDate_tz: EVENT_ZONE,
      endTime: '16:00',
      recurrenceType: null,
      upcomingDates: [at(6, 14, 0, EVENT_ZONE)],
    },
  },
]

// The calendar of a place, as a place page's Calendar button opens it. Filters a visitor adds
// in the story are answered by the mock backend rather than these classes.
const activeFilters = { ...DEFAULT_FILTERS, region: 'gb' }
const activeParams = filtersToParams(activeFilters)

// A class whose title throws when read, so the grid fails while it draws. Deliberately unlike the
// seeded feed: what is being previewed is the BOUNDARY, and a feed event that cannot be read is
// the cheapest honest way to trip it.
const withUnreadableTitle = (events: CalendarSourceEvent[]): CalendarSourceEvent[] => {
  const [first, ...rest] = events
  const unreadable = { ...first }

  Object.defineProperty(unreadable, 'title', {
    get() {
      throw new Error('The feed event cannot be read.')
    },
  })

  return [unreadable, ...rest]
}

function CalendarCase({
  poisoned,
  state,
  surface,
}: ViewArgs & { poisoned: boolean; state: StoryFallbackArg }) {
  const { locale } = useLocale()
  const events = useMemo(() => mockCalendarEvents(), [])

  return (
    <ViewStory
      example={poisoned ? 'Grid failure' : 'Calendar'}
      path="/calendar"
      seed={(client: QueryClient) =>
        // The calendar reads one key for every date, so the place's key answers it.
        client.setQueryData<CalendarSourceEvent[]>(
          ['calendar', filtersKey(activeFilters), locale],
          poisoned ? withUnreadableTitle(events) : events,
        )
      }
      state={state}
      surface={surface}
    >
      <SeedSearchParams params={activeParams}>
        <CalendarView view="month" />
      </SeedSearchParams>
    </ViewStory>
  )
}

const calendarCase = (poisoned = false, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: ({ surface }) => <CalendarCase poisoned={poisoned} state={state} surface={surface} />,
})

export const Month = calendarCase()

/**
 * The grid throws while rendering. The boundary sits BELOW the header (#89), so the month nav, the
 * view picker, the filter button, the close control and the pills stay usable.
 */
export const GridFailure = calendarCase(true)

/** The drawer's own chrome while the feed is still being read. */
export const Loading = calendarCase(false, LOADING)
