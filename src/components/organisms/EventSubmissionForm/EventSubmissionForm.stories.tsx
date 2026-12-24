import type { Meta, StoryObj } from '@storybook/react-vite'
import type { FixIntent, ListingDraft, ListingReport } from '@/lib/event-submission'
import type { EventSubmissionFormProps } from '@/components/organisms/EventSubmissionForm/EventSubmissionForm'

import { useState } from 'react'
import { DateTime } from 'luxon'
import { expect, userEvent, waitFor, within } from 'storybook/test'

// Not in the organisms barrel: it is reached only through the lazy submit view.
import { EventSubmissionForm } from '@/components/organisms/EventSubmissionForm/EventSubmissionForm'
import { EMPTY_SENDER } from '@/config/store'
import { EMPTY_REPORT, emptyDraft, eventToDraft, previewEvent } from '@/lib/event-submission'
import { mockEvent } from '@/mocks/events'
import { refuseSubmissions } from '@/mocks/refusal'

const context = {
  path: '/add',
  pageUrl: 'https://host.example/classes',
  locale: 'en',
  userAgent: 'Storybook',
}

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
const correction = { event: mockEvent, baseDraft: published }

const noop = () => {}

/**
 * A self-contained panel: it owns the draft, step and answers its view would hold in the store, so
 * Continue, the step bar and Edit walk the flow the way the view does. A phone's width,
 * where the weekday pills meet the 44px tap floor.
 */
function Panel(props: EventSubmissionFormProps) {
  const [draft, setDraft] = useState(props.draft)
  const [step, setStep] = useState(props.step)
  // The store's own rule, so the panel walks the steps the way the view does.
  const [reviewed, setReviewed] = useState(props.step === 'review')
  const [sent, setSent] = useState(props.sent)
  const [sender, setSender] = useState(props.sender)
  const [report, setReport] = useState<ListingReport>(props.report ?? EMPTY_REPORT)
  const [intent, setIntent] = useState<FixIntent | null>(props.intent ?? null)
  const [distinct, setDistinct] = useState<number[]>(props.distinct ?? [])
  const listing = previewEvent(draft, {
    path: '/add',
    title: draft.title || (props.correction ? props.correction.event.title : ''),
    base: props.correction
      ? { event: props.correction.event, draft: props.correction.baseDraft }
      : undefined,
  })

  return (
    <div className="flex max-h-[640px] w-[390px] shrink-0 flex-col rounded-lg border border-divider bg-background">
      <EventSubmissionForm
        {...props}
        distinct={distinct}
        draft={draft}
        intent={intent}
        listing={listing}
        report={report}
        reviewed={reviewed}
        sender={sender}
        sent={sent}
        step={step}
        onAnswer={(next, at) => {
          setIntent(next)
          setStep(at)
          if (at === 'review') setReviewed(true)
        }}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onClose={() => setSent(false)}
        onDistinct={(ids) => setDistinct((current) => [...new Set([...current, ...ids])])}
        onReport={(patch) => setReport((current) => ({ ...current, ...patch }))}
        onSender={(patch) => setSender((current) => ({ ...current, ...patch }))}
        onSent={() => setSent(true)}
        onStep={(next) => {
          setStep(next)
          if (next === 'review') setReviewed(true)
        }}
      />
    </div>
  )
}

const meta = {
  component: EventSubmissionForm,
  args: {
    context,
    draft: empty,
    step: 'where',
    sent: false,
    sender: EMPTY_SENDER,
    languageOptions: ['en', 'fr', 'de', 'hi'],
    listing: previewEvent(empty, { path: '/add', title: '' }),
    onChange: noop,
    onStep: noop,
    onSender: noop,
    onSent: noop,
    onClose: noop,
  },
  // The panel holds these in its own state, as the view does, so a control could not change them.
  argTypes: {
    draft: { control: false },
    sender: { control: false },
    report: { control: false },
    intent: { control: false },
    distinct: { control: false },
    listing: { control: false },
    reviewed: { control: false },
  },
  // Keyed on what seeds the panel's own state, so a changed setting starts it over.
  render: (args) => <Panel key={`${args.step}-${args.sent}`} {...args} />,
} satisfies Meta<typeof EventSubmissionForm>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The add-a-class flow: Place, Time, Details and Check, with the step bar. A correction asks "What
 * needs fixing?" first. Each panel is live: Continue, the step bar and Edit walk it.
 */
export const Default: Story = {}

/** Check, filled in: every line with Edit, the empty website with Add. */
export const Filled: Story = {
  args: { draft: filled, step: 'review' },
}

/** A time in the room blocks Continue and says where the time goes. */
export const RoomHoldsTheTime: Story = {
  args: { draft: { ...filled, room: 'Upstairs 7.30pm' }, step: 'where' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(await canvas.findByRole('button', { name: 'Continue' }))
    await expect(await canvas.findByText('Put the time in the Time step.')).toBeVisible()
  },
}

/** An online class: a join link and the city it is hosted from, which places it in a region. */
export const Online: Story = {
  args: {
    draft: { ...filled, eventType: 'online', address: null, onlineUrl: '' },
    step: 'where',
  },
}

/** A correction opens on its six answers, each opening only its own step. */
export const Correction: Story = {
  args: { draft: published, correction, step: 'fix' },
}

/** A correction's Check lists only what changed, as Was and Now with Undo. */
export const CorrectionCheck: Story = {
  args: {
    draft: { ...published, venueName: 'Cambridge Guildhall', startTime: '19:30', endTime: '21:00' },
    correction,
    step: 'review',
  },
}

/** A correction that reports what no field holds, here that the class has stopped. */
export const CorrectionNote: Story = {
  args: {
    draft: published,
    correction,
    intent: 'stopped',
    report: { ...EMPTY_REPORT, stopped: true },
    step: 'note',
  },
}

/**
 * A class at about the same place already meets at the same time. Naming it is a suggestion, not
 * a stop: Send stays available, and "It's a different class" takes the notice away.
 */
export const MayAlreadyBeListed: Story = {
  args: {
    draft: filled,
    step: 'review',
    duplicates: [{ id: 404, title: mockEvent.title, path: '/gb/london/404', event: mockEvent }],
  },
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

/** The intake refused the sender's address. */
export const RefusedEmail: Story = {
  args: { draft: filled, step: 'review' },
  beforeEach: refuseSubmissions('invalid_email', 'senderEmail'),
  play: async ({ canvasElement }) => {
    const canvas = await send(canvasElement)

    await expect(await canvas.findByText('Enter a valid email address.')).toBeVisible()
  },
}

/** The intake refused a link in the text. */
export const RefusedLinks: Story = {
  args: { draft: filled, step: 'review' },
  beforeEach: refuseSubmissions('urls_not_allowed'),
  play: async ({ canvasElement }) => {
    const canvas = await send(canvasElement)

    await expect(await canvas.findByText(/Links are not allowed/)).toBeVisible()
  },
}

/** Any other refusal, which gets the generic sentence. */
export const RefusedUnknown: Story = {
  args: { draft: filled, step: 'review' },
  beforeEach: refuseSubmissions('something_new'),
  play: async ({ canvasElement }) => {
    const canvas = await send(canvasElement)

    await expect(await canvas.findByText(/wasn't sent/)).toBeVisible()
  },
}

/** The receipt: our admins check the submission before it appears. */
export const Sent: Story = {
  args: { draft: filled, step: 'review', sent: true },
}
