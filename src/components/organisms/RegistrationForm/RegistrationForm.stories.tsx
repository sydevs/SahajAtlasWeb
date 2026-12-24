import type { Meta, StoryObj } from '@storybook/react-vite'
import type { EventSchedule } from '@/types'

import { expect, userEvent, waitFor, within } from 'storybook/test'

// Not in the organisms barrel: it is reached only through the RegistrationView drawer.
import { RegistrationForm } from '@/components/organisms/RegistrationForm/RegistrationForm'
import { refuseSubmissions } from '@/mocks/refusal'

// A week out and two weeks out, so the date options read "Next week" and "In 2 weeks" on any day.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const upcomingDates = [new Date(Date.now() + WEEK_MS), new Date(Date.now() + 2 * WEEK_MS)]

const meta = {
  component: RegistrationForm,
  args: {
    eventId: 1,
    eventTitle: 'Saturday Morning Meditation',
    eventUrl: 'https://atlas.example/e/1',
    isOnline: false,
    questions: [],
    recurrenceType: 'WEEKLY',
    upcomingDates,
  },
  // Dates, DOM nodes and test seams take no typing.
  argTypes: {
    upcomingDates: { control: false },
    calendar: { control: false },
    registerSlot: { control: false },
    initialSubmitted: { control: false },
    initialRefusal: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="max-w-md rounded-lg border border-divider p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RegistrationForm>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The native form as it renders in the drawer body, ending in one full-width Register. In the
 * drawer, Register renders in the footer and stays on screen. It stays disabled until the security
 * check passes, with the line under it saying why.
 */
export const Default: Story = {}

/**
 * Custom questions from the CMS render as extra fields below the standard ones, which a plain
 * class does not carry.
 */
export const WithQuestions: Story = {
  args: { eventId: 3, eventTitle: 'Beginners Course', questions: ['referral', 'experience'] },
}

// What a visitor does: name, address, then Register once the security check has answered.
const fillAndRegister = async (canvasElement: HTMLElement, email = 'anna@example.com') => {
  const canvas = within(canvasElement)

  await userEvent.type(await canvas.findByLabelText('Your name'), 'Anna Novak')
  await userEvent.type(await canvas.findByLabelText('Your email'), email)

  const register = await canvas.findByRole('button', { name: 'Register' })

  await waitFor(() => expect(register).toBeEnabled())
  await userEvent.click(register)

  return canvas
}

/**
 * An address without its ending is flagged on its own box as soon as the visitor leaves it, before
 * Register.
 */
export const MistypedEmail: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.type(await canvas.findByLabelText('Your email'), 'anna@gmail')
    await userEvent.tab()
    await expect(await canvas.findByText('Enter a valid email address.')).toBeVisible()
  },
}

/**
 * SahajCloud refused the address (`disposable_email`, naming `senderEmail`). A refusal the visitor
 * can fix lands on the field it names, in the same words the report-an-issue form uses (#259).
 */
export const RefusedOnAField: Story = {
  beforeEach: refuseSubmissions('disposable_email', 'senderEmail'),
  play: async ({ canvasElement }) => {
    const canvas = await fillAndRegister(canvasElement, 'anna@mailinator.com')

    await expect(await canvas.findByText(/email provider is not accepted/)).toBeVisible()
  },
}

/**
 * A refusal about the request rather than an input (`captcha_failed`) gets its own sentence above
 * Register, never the generic title or the server's English message.
 */
export const RefusedTheRequest: Story = {
  beforeEach: refuseSubmissions('captcha_failed'),
  play: async ({ canvasElement }) => {
    const canvas = await fillAndRegister(canvasElement)

    await expect(await canvas.findByText(/security check needs doing again/)).toBeVisible()
  },
}

// A real weekly recurrence, so the calendar links carry an actual RRULE and TZID.
const weeklySchedule: EventSchedule = {
  firstDate: new Date('2026-07-01T17:30:00Z'),
  firstDate_tz: 'Europe/Prague',
  endTime: '20:45',
  recurrenceType: 'WEEKLY',
  interval: 1,
  weekdays: ['WE'],
  upcomingDates,
}

/**
 * After a registration is accepted: its first line names the date chosen and the email address.
 * Under it sit Add to calendar and Invite a friend, with Share and Copy link.
 */
export const Confirmation: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await fillAndRegister(canvasElement)

    await expect(await canvas.findByText(/See you on/)).toBeVisible()
  },
  args: {
    eventId: 5,
    eventTitle: 'Evening Meditation',
    eventUrl: 'https://atlas.example/e/5',
    calendar: {
      id: 5,
      title: 'Evening Meditation',
      schedule: weeklySchedule,
      location: '5 Market St, Prague',
      url: 'https://atlas.example/e/5',
    },
  },
}

/**
 * The confirmation for an event with no link to give out, on a host page whose address the widget
 * declined to take (issue #115): the invite-a-friend block drops and the calendar entry carries no
 * URL line.
 */
export const ConfirmationWithNothingToLink: Story = {
  play: Confirmation.play,
  args: {
    eventId: 6,
    eventTitle: 'Evening Meditation',
    eventUrl: undefined,
    calendar: {
      id: 6,
      title: 'Evening Meditation',
      schedule: weeklySchedule,
      location: '5 Market St, Prague',
    },
  },
}
