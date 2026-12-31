import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, within } from 'storybook/test'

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

// The dialog portals to the overlay layer, so a play reads it from the document, not the canvas.
const findDialog = async (canvasElement: HTMLElement) =>
  within(await within(canvasElement.ownerDocument.body).findByRole('dialog'))

const meta = {
  component: ReportIssueModal,
  parameters: { ...OWN_FRAME_STORY },
  // Its one caller is an error screen's Report an issue (`FallbackActions`), which hands the store
  // the thrown string the report quotes back as context. Opened bare, these would pin no screen.
  beforeEach: () => {
    useReportModal.getState().openReport('SahajCloud answered 404')

    return () => useReportModal.getState().closeReport()
  },
} satisfies Meta<typeof ReportIssueModal>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The report form an operator authored, over whatever screen it was opened from. Esc, the backdrop
 * and × all close it, and opening it again starts a fresh form.
 */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const modal = await findDialog(canvasElement)

    await expect(await modal.findByLabelText('What went wrong?')).toBeVisible()
  },
}

/** The form could not be read: the dialog keeps its title, says so, and offers Close. */
export const Unavailable: Story = {
  beforeEach: nameDeletedForm,
  play: async ({ canvasElement }) => {
    const modal = await findDialog(canvasElement)

    await expect(await modal.findByRole('alert')).toBeVisible()
  },
}
