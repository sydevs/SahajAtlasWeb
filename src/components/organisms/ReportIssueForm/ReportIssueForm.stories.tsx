import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReportContext } from '@/lib/report'

import { expect, fn, userEvent, waitFor, within } from 'storybook/test'

// Not in the organisms barrel: only the ReportIssueModal host is.
import { ReportIssueForm } from '@/components/organisms/ReportIssueForm/ReportIssueForm'
import { blockSecurityCheck } from '@/mocks/challenge-page'
import { refuseSubmissions } from '@/mocks/refusal'
import { mockReportForm, mockRichReportForm } from '@/mocks/report-form'
import { OWN_FRAME_STORY } from '@/storybook'

// What the ReportIssueModal host assembles: the fields a viewer never types.
const context: ReportContext = {
  path: '/india/pune/e/42',
  pageUrl: 'https://sahajayoga.example/find-a-class',
  locale: 'en',
  client: 'Sahaja Yoga UK',
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
}

const meta = {
  component: ReportIssueForm,
  args: { context, form: mockReportForm, onClose: fn() },
  // The panel the modal supplies in the app, so the form shows at its width and surface.
  decorators: [
    (Story) => (
      <div className="flex max-w-md flex-col overflow-hidden rounded-2xl border border-divider bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReportIssueForm>

export default meta

type Story = StoryObj<typeof meta>

// What a visitor does: say what is wrong, then press Send once the security check has answered.
const describeAndSend = async (
  canvasElement: HTMLElement,
  message = 'The Tuesday class has moved to a new room.',
) => {
  const canvas = within(canvasElement)

  await userEvent.type(await canvas.findByLabelText('What went wrong?'), message)

  const send = await canvas.findByRole('button', { name: 'Send report' })

  await waitFor(() => expect(send).toBeEnabled())
  await userEvent.click(send)

  return canvas
}

export const Default: Story = {}

/**
 * A richer authored form: prose, a required select, a consent box and the operator's own submit
 * label. It also carries one block type this build cannot render, which is dropped, not thrown on.
 */
export const AuthoredFields: Story = {
  args: { form: mockRichReportForm },
}

/**
 * Each field shows its own inline error as the visitor types, tied to the control with
 * `aria-describedby`, and submit stays disabled.
 */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.type(await canvas.findByLabelText('What went wrong?'), 'too short')
    await userEvent.type(await canvas.findByLabelText('Email (optional)'), 'not-an-email')
    await expect(await canvas.findByText('Please write at least 10 characters.')).toBeVisible()
    await expect(await canvas.findByText('Enter a valid email address.')).toBeVisible()
  },
}

/**
 * The security check could not run, as on a host page that blocks it: the form says so above
 * its buttons, Send stays off, and Try again loads a fresh check.
 */
export const SecurityCheckBlocked: Story = {
  parameters: { ...OWN_FRAME_STORY },
  beforeEach: blockSecurityCheck,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await expect(await canvas.findByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(await canvas.findByRole('button', { name: 'Send report' })).toBeDisabled()
  },
}

/**
 * SahajCloud refused the report, here over the link in it: the line above the buttons says what to
 * change, and what the visitor wrote stays in the fields for another try.
 */
export const Refused: Story = {
  parameters: { ...OWN_FRAME_STORY },
  beforeEach: refuseSubmissions('urls_not_allowed'),
  play: async ({ canvasElement }) => {
    const message = 'The Tuesday class has moved, see https://example.org/classes for where.'
    const canvas = await describeAndSend(canvasElement, message)

    await expect(await canvas.findByText(/Links are not allowed/)).toBeVisible()
    await expect(canvas.getByLabelText('What went wrong?')).toHaveValue(message)
  },
}

/**
 * After a stored report, showing the operator's own confirmation copy when they authored one. The
 * screen follows the mutation's success and nothing else.
 */
export const ThankYou: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await describeAndSend(canvasElement)

    await expect(await canvas.findByText(/your report is on its way/)).toBeVisible()
  },
}
