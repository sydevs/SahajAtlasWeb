import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, waitFor, within } from 'storybook/test'

// Not in the organisms barrel: it is reached only through the RegistrationView drawer.
import { RegistrationForm } from '@/components/organisms/RegistrationForm/RegistrationForm'
import { useRegistrationDraft } from '@/config/store'
import { mockEvent, mockEventMinimal } from '@/mocks/events'
import { blockSecurityCheck } from '@/mocks/challenge-page'
import { refuseSubmissions } from '@/mocks/refusal'
import { OWN_FRAME_STORY } from '@/storybook'

const meta = {
  component: RegistrationForm,
  args: { event: mockEventMinimal },
  // The form keeps a half-filled draft per class, which would carry one story's typing into the
  // next and end every scripted story on the same mistyped address.
  beforeEach: () => useRegistrationDraft.getState().clearDraft(),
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
 * The questions a class turns on in SahajCloud render as extra, optional fields below the
 * standard ones.
 */
export const WithQuestions: Story = { args: { event: mockEvent } }

/** A class that offers its mailing list adds the opt-in box, unticked, above the privacy note. */
export const MailingList: Story = {
  args: { event: { ...mockEventMinimal, id: 142, offersMailingList: true } },
}

/**
 * An online class says where its join link will arrive, above Register and again on the
 * confirmation, and its dates read in the visitor's own time zone.
 */
export const Online: Story = {
  args: { event: { ...mockEventMinimal, id: 143, eventType: 'online' } },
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
  parameters: { ...OWN_FRAME_STORY },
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
  parameters: { ...OWN_FRAME_STORY },
  beforeEach: refuseSubmissions('captcha_failed'),
  play: async ({ canvasElement }) => {
    const canvas = await fillAndRegister(canvasElement)

    await expect(await canvas.findByText(/security check needs doing again/)).toBeVisible()
  },
}

/**
 * The security check could not run, as on a host page that blocks it: the form says so above
 * Register, which stays off, and Try again loads a fresh check.
 */
export const SecurityCheckBlocked: Story = {
  parameters: { ...OWN_FRAME_STORY },
  beforeEach: blockSecurityCheck,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await expect(await canvas.findByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(await canvas.findByRole('button', { name: 'Register' })).toBeDisabled()
  },
}

/**
 * After a registration is accepted: its first line names the date chosen and the email address.
 * Under it sit Add to calendar and Invite a friend, with Share and Copy link.
 */
export const Confirmation: Story = {
  args: { event: mockEvent },
  play: async ({ canvasElement }) => {
    const canvas = await fillAndRegister(canvasElement)

    await expect(await canvas.findByText(/See you on/)).toBeVisible()
  },
}
