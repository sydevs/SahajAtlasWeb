import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ListingDraft, OpenedListing } from '@/lib/event-submission'
import type { GeoFeature } from '@/types'

import { DateTime } from 'luxon'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'

// Not in the organisms barrel: it is reached only through the lazy submit view.
import { EventSubmissionForm } from '@/components/organisms/EventSubmissionForm/EventSubmissionForm'
import { geojsonQuery } from '@/config/api'
import { queryClient } from '@/config/query-client'
import { useListingDraft } from '@/config/store'
import { draftPreviewSchedule, emptyDraft, eventToDraft } from '@/lib/event-submission'
import { mockEvent } from '@/mocks/events'
import { blockSecurityCheck } from '@/mocks/challenge-page'
import { refuseSubmissions } from '@/mocks/refusal'
import { mockGeojson } from '@/mocks/regions'
import { OWN_FRAME_STORY } from '@/storybook'

const empty = emptyDraft('Europe/London', ['en'])

// The next Thursday, so the draft's first date is ahead on any day.
const nextThursday = DateTime.local().plus({ weeks: 1 }).set({ weekday: 4 }).toISODate()

const filled: ListingDraft = {
  ...empty,
  address: {
    mapboxId: 'dXJuOm1ieGFkcjoxMjM0',
    label: '16 Ramsden Rd, London SW12 8QY, United Kingdom',
    street: '16 Ramsden Rd',
    postCode: 'SW12 8QY',
    city: 'London',
    country: 'GB',
    latitude: 51.4433,
    longitude: -0.1527,
    location: { placeId: 'dXJuOm1ieHBsYzpBUVRC' },
  },
  venueName: 'Balham Library',
  room: 'Upstairs hall',
  firstDate: nextThursday,
  startTime: '19:00',
  endTime: '20:30',
  repeats: 'weekly',
  weekdays: ['TH'],
  showContact: true,
  contactName: 'Ada',
  contactPhone: '+44 20 7946 0000',
  contactEmail: 'ada@example.org',
  description: 'A guided meditation for beginners. Bring a shawl.',
}

const published = eventToDraft(mockEvent)

type Store = ReturnType<typeof useListingDraft.getState>

/**
 * Opens a session before the story renders, as the submit view does on its route, and closes it
 * after. `then` moves the session on to a state no opening has: an answer, a report, a receipt.
 */
const session =
  (opened: OpenedListing, then: (store: Store) => void = () => {}) =>
  () => {
    const store = useListingDraft.getState()

    store.start({ key: 'story', entry: 'story' }, opened)
    then(store)

    return () => useListingDraft.setState(useListingDraft.getInitialState())
  }

const meta = {
  component: EventSubmissionForm,
  args: { path: '/add', onClose: fn() },
  parameters: {
    // The session is the store's, so no setting here changes what a story shows.
    controls: { disable: true },
    // One store per document: on a Docs page each example gets a frame, and a session, of its own.
    docs: { story: { ...OWN_FRAME_STORY.docs.story, height: '680px' } },
  },
  decorators: [
    // A phone's width, where the weekday pills meet the 44px tap floor.
    (Story) => (
      <div className="flex max-h-[640px] w-[390px] shrink-0 flex-col rounded-lg border border-divider bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventSubmissionForm>

export default meta

type Story = StoryObj<typeof meta>

/**
 * Adding a class opens on Place, the first of Place, Time, Details and Check. Each panel is live:
 * Continue, the step bar and Edit walk it.
 */
export const Default: Story = {
  beforeEach: session({ draft: empty, step: 'where' }),
}

/** Time: how often, the day and the hours, read back underneath as the class page will say it. */
export const Time: Story = {
  beforeEach: session({ draft: filled, step: 'when' }),
}

/** Details: the languages, the contact, and what the class page says about it. */
export const Details: Story = {
  beforeEach: session({ draft: filled, step: 'details' }),
}

/** Check, filled in: every line with Edit, the empty website with Add. */
export const Filled: Story = {
  beforeEach: session({ draft: filled, step: 'review' }),
}

/** A time in the room blocks Continue and says where the time goes. */
export const RoomHoldsTheTime: Story = {
  beforeEach: session({ draft: { ...filled, room: 'Upstairs 7.30pm' }, step: 'where' }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(await canvas.findByRole('button', { name: 'Continue' }))
    await expect(await canvas.findByText('Put the time in the Time step.')).toBeVisible()
  },
}

/** An online class: a join link and the city it is hosted from, which places it in a region. */
export const Online: Story = {
  beforeEach: session({
    draft: { ...filled, eventType: 'online', address: null, onlineUrl: '' },
    step: 'where',
  }),
}

/** A correction opens on its six answers, each opening only its own step. */
export const Correction: Story = {
  args: { event: mockEvent, path: `${mockEvent.path}/correct` },
  beforeEach: session({ draft: published, base: published, step: 'fix' }),
}

/** A correction's Check lists only what changed, as Was and Now with Undo. */
export const CorrectionCheck: Story = {
  args: Correction.args,
  beforeEach: session({
    draft: { ...published, venueName: 'Cambridge Guildhall', startTime: '19:30', endTime: '21:00' },
    base: published,
    step: 'review',
  }),
}

/** A correction that reports what no field holds, here that the class has stopped. */
export const CorrectionNote: Story = {
  args: Correction.args,
  beforeEach: session({ draft: published, base: published, step: 'fix' }, (store) => {
    store.setReport({ stopped: true })
    store.answer('stopped', 'note')
  }),
}

// A class already on the map at the draft's own door and hour, as the feed would list it.
const listed: GeoFeature = {
  type: 'Feature',
  id: 404,
  geometry: {
    type: 'Point',
    coordinates: [filled.address?.longitude ?? 0, filled.address?.latitude ?? 0],
  },
  properties: {
    id: 404,
    title: mockEvent.title,
    eventType: 'offline',
    languages: ['en'],
    schedule: draftPreviewSchedule(filled),
    region: mockGeojson.features[0].properties.region,
    webPath: '/gb/london/404',
  },
}

/**
 * A class at about the same place already meets at the same time. Naming it is a suggestion, not
 * a stop: Send stays available, and "It's a different class" takes the notice away.
 */
export const MayAlreadyBeListed: Story = {
  beforeEach: [
    // The form looks for duplicates in the feed the map already loaded, and never fetches it.
    () => {
      const { queryKey } = geojsonQuery('en')

      queryClient.setQueryData(queryKey, { ...mockGeojson, features: [listed] })

      return () => queryClient.removeQueries({ queryKey })
    },
    session({ draft: filled, step: 'review' }),
  ],
}

// Check, filled in: the visitor adds their address and presses Send once the security check is done.
const send = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement)

  await userEvent.type(await canvas.findByLabelText('Your email (not shown)'), 'ada@example.org')

  const button = await canvas.findByRole('button', { name: 'Send for review' })

  await waitFor(() => expect(button).toBeEnabled())
  await userEvent.click(button)

  return canvas
}

/** The intake refused the sender's address, which the field says. */
export const RefusedEmail: Story = {
  beforeEach: [
    refuseSubmissions('invalid_email', 'senderEmail'),
    session({ draft: filled, step: 'review' }),
  ],
  play: async ({ canvasElement }) => {
    const canvas = await send(canvasElement)

    await expect(await canvas.findByText('Enter a valid email address.')).toBeVisible()
  },
}

/** A refusal about no one field, here a link in the text, is said above Send. */
export const RefusedLinks: Story = {
  beforeEach: [refuseSubmissions('urls_not_allowed'), session({ draft: filled, step: 'review' })],
  play: async ({ canvasElement }) => {
    const canvas = await send(canvasElement)

    await expect(await canvas.findByText(/Links are not allowed/)).toBeVisible()
  },
}

/**
 * The security check could not run, as on a host page that blocks it: the Check step says so,
 * Send stays off, and Try again loads a fresh check.
 */
export const SecurityCheckBlocked: Story = {
  beforeEach: [blockSecurityCheck, session({ draft: filled, step: 'review' })],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const retry = await canvas.findByRole('button', { name: 'Try again' })

    // The notice sits at the foot of the step, above Send.
    retry.scrollIntoView({ block: 'center' })
    await expect(retry).toBeVisible()
    await expect(await canvas.findByRole('button', { name: 'Send for review' })).toBeDisabled()
  },
}

/** The receipt: our admins check the submission before it appears. */
export const Sent: Story = {
  beforeEach: session({ draft: filled, step: 'review' }, (store) => store.markSent()),
}
