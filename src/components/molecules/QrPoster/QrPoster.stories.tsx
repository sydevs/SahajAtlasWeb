import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, mocked, userEvent, within } from 'storybook/test'

// This is not in the molecules barrel: EventDetails reaches it by leaf path, like ShareContent.
import { QrPoster } from '@/components/molecules/QrPoster/QrPoster'
import { encodeQr } from '@/lib/share/qr'

const meta = {
  component: QrPoster,
  args: {
    label: 'Evening Meditation at The Hut',
    url: 'https://wemeditate.com/map/gb/south-east/london/balham-library/1392',
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof QrPoster>

export default meta

type Story = StoryObj<typeof meta>

/** The closed row at the bottom of a class page. */
export const Default: Story = {}

/**
 * The row opened: the encoder loads on opening (one `uqr` chunk) and the class link is drawn black
 * on white in both themes, with a download sized for printing.
 */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(await canvas.findByRole('button', { name: /QR code/i }))
    await expect(await canvas.findByRole('button', { name: /download/i })).toBeVisible()
  },
}

/** The opened row when the encoder failed to load, as a failed chunk request leaves it. */
export const Failed: Story = {
  beforeEach: () => {
    mocked(encodeQr).mockRejectedValue(new Error('The encoder chunk did not load'))
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(await canvas.findByRole('button', { name: /QR code/i }))
    await expect(await canvas.findByRole('alert')).toBeVisible()
  },
}
