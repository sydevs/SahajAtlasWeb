import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReportIssueFormProps } from '@/components/organisms/ReportIssueForm/ReportIssueForm'
import type { ReportContext } from '@/lib/report'

import { useState } from 'react'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'

// Not in the organisms barrel: only the ReportIssueModal host is.
import { ReportIssueForm } from '@/components/organisms/ReportIssueForm/ReportIssueForm'
import { Button } from '@/components/atoms/Button'
import { Modal, ModalContent } from '@/components/atoms/Modal'
import { blockSecurityCheck } from '@/mocks/challenge-page'
import { mockReportForm, mockRichReportForm } from '@/mocks/report-form'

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

function ModalHost(props: ReportIssueFormProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button color="primary" onClick={() => setOpen(true)}>
        Report an issue
      </Button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent
          description="Tell us what's wrong and we'll pass it on to the team."
          title="Report an issue"
        >
          <ReportIssueForm {...props} onClose={() => setOpen(false)} />
        </ModalContent>
      </Modal>
    </>
  )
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
 * The form in the real Modal, with its chrome, the portal into the themed root, and the Esc,
 * backdrop and × dismissals the app ships, opened by its button. The modal unmounts its content on close, so reopening
 * starts a fresh form with a new challenge.
 */
export const InTheModal: Story = {
  render: (args) => <ModalHost {...args} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', { name: 'Report an issue' }),
    )
    await expect(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'Report an issue',
      }),
    ).toBeVisible()
  },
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
  beforeEach: blockSecurityCheck,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await expect(await canvas.findByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(await canvas.findByRole('button', { name: 'Send report' })).toBeDisabled()
  },
}

/**
 * After a stored report, showing the operator's own confirmation copy when they authored one. The
 * screen follows the mutation's success and nothing else.
 */
export const ThankYou: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.type(
      await canvas.findByLabelText('What went wrong?'),
      'The Tuesday class has moved to a new room.',
    )

    const send = await canvas.findByRole('button', { name: 'Send report' })

    // The security check hands its token a moment after the form mounts.
    await waitFor(() => expect(send).toBeEnabled())
    await userEvent.click(send)
    await expect(await canvas.findByText(/your report is on its way/)).toBeVisible()
  },
}
