import type { Meta, StoryObj } from '@storybook/react-vite'
import type { EventSchedule } from '@/types'

import { expect, userEvent, within } from 'storybook/test'

// This is not in the molecules barrel, since it would go eager. Import it from the co-located file.
import { AddToCalendar } from '@/components/molecules/AddToCalendar/AddToCalendar'

// A weekly Wednesday 19:30-20:45 class in Prague, with a cancelled week.
// This shape exercises RRULE, EXDATE, and TZID in the downloaded file.
const weekly: EventSchedule = {
  firstDate: new Date('2026-07-01T17:30:00Z'),
  firstDate_tz: 'Europe/Prague',
  endTime: '20:45',
  recurrenceType: 'WEEKLY',
  interval: 1,
  weekdays: ['WE'],
  exclusions: [{ startDate: new Date('2026-08-12T00:00:00Z') }],
  upcomingDates: [new Date('2026-07-22T17:30:00Z')],
}

const oneOff: EventSchedule = {
  firstDate: new Date('2026-09-19T08:00:00Z'),
  firstDate_tz: 'Europe/London',
  endTime: '11:00',
  upcomingDates: [new Date('2026-09-19T08:00:00Z')],
}

// ⚠ The feed addresses here are fictional, so no subscribe row can work in Storybook: SahajCloud
// mints them with a signed token. The stories show the menu, its order and which rows are anchors.
const meta = {
  component: AddToCalendar,
  args: {
    event: {
      id: 1,
      title: 'Evening Meditation',
      schedule: weekly,
      location: '5 Market St, Prague',
      url: 'https://atlas.example/e/1',
      calendarFeedUrl: 'https://cloud.example/api/events/calendar/eyJhb.eyJldg.s1gn.ics',
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AddToCalendar>

export default meta

type Story = StoryObj<typeof meta>

/** The registration confirmation's calendar row, once a visitor has signed up for a weekly class. */
export const Default: Story = {}

/**
 * The menu open: Apple, Google, Outlook.com and Office 365 subscribe to the class's feed, which
 * clears itself when a session is cancelled. Yahoo receives the single next session, and the
 * downloaded .ics carries the recurrence, the timezone and the cancelled week.
 */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await body.findByRole('button', { name: /add to calendar/i }))
    await expect(await body.findByRole('menuitem', { name: /download \.ics/i })).toBeVisible()
  },
}

/**
 * A one-off with a feed address. There is no RRULE, so the downloaded .ics and Yahoo carry the same
 * single date, and the subscribing rows point at a feed holding that one session.
 */
export const OneOff: Story = {
  args: {
    event: {
      id: 2,
      title: 'Introduction to Meditation',
      schedule: oneOff,
      location: 'Cambridge Guildhall',
      url: 'https://atlas.example/e/2',
      calendarFeedUrl: 'https://cloud.example/api/events/calendar/eyJhb.eyJvbg.s1gn.ics',
    },
  },
}

/**
 * An online class carries no LOCATION: the event page's where line names where the class is hosted
 * from, which as a calendar location would send the viewer to a city they have no business in. The
 * event's own page rides the description instead.
 */
export const OnlineClass: Story = {
  args: {
    event: {
      id: 3,
      title: 'Online Meditation',
      schedule: weekly,
      url: 'https://atlas.example/e/3',
      calendarFeedUrl: 'https://cloud.example/api/events/calendar/eyJhb.eyJvbA.s1gn.ics',
    },
  },
}

/**
 * An unpublished class, a finished one, or an event read that came back without the feed address.
 * Apple and Google drop out, since a subscribe row with nothing to subscribe to is inert. Outlook.com
 * and Office 365 fall back to the single-session compose link Yahoo uses throughout.
 */
export const NoFeedAddress: Story = {
  args: {
    event: {
      id: 4,
      title: 'Morning Meditation',
      schedule: oneOff,
      location: 'Cambridge Guildhall',
      url: 'https://atlas.example/e/4',
    },
  },
}
