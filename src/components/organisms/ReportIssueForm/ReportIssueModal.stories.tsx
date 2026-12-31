import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, within } from 'storybook/test'

import { Button } from '@/components/atoms/Button'
import { ReportIssueModal } from '@/components/organisms/ReportIssueForm'
import { atlasConfigQuery } from '@/config/api/fetch'
import { queryClient } from '@/config/query-client'
import { useReportModal } from '@/config/store'
import { OWN_FRAME_STORY } from '@/storybook'

// An id no fixture answers to, as when the form an atlas names has been deleted.
const DELETED_FORM = 999

function nameDeletedForm() {
  const { queryKey } = atlasConfigQuery()

  queryClient.setQueryData(queryKey, { availableLocales: ['en'], reportIssueForm: DELETED_FORM })

  return () => queryClient.removeQueries({ queryKey })
}

// What a visitor does: press the link an error screen or a class offers.
const openReport = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    await within(canvasElement).findByRole('button', { name: 'Report an issue' }),
  )

  return within(await within(canvasElement.ownerDocument.body).findByRole('dialog'))
}

const meta = {
  component: ReportIssueModal,
  parameters: { ...OWN_FRAME_STORY },
  beforeEach: () => () => useReportModal.getState().closeReport(),
  // The modal is mounted once for the whole widget, and any screen opens it through the store.
  render: (args) => (
    <>
      <Button color="primary" onClick={() => useReportModal.getState().openReport()}>
        Report an issue
      </Button>
      <ReportIssueModal {...args} />
    </>
  ),
} satisfies Meta<typeof ReportIssueModal>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The report form an operator authored, over whatever screen it was opened from. Esc, the backdrop
 * and × all close it, and opening it again starts a fresh form.
 */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const modal = await openReport(canvasElement)

    await expect(await modal.findByLabelText('What went wrong?')).toBeVisible()
  },
}

/** The form could not be read: the dialog keeps its title, says so, and offers Close. */
export const Unavailable: Story = {
  beforeEach: nameDeletedForm,
  play: async ({ canvasElement }) => {
    const modal = await openReport(canvasElement)

    await expect(await modal.findByRole('alert')).toBeVisible()
  },
}
