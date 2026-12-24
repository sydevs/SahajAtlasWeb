import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, within } from 'storybook/test'

import { ShareContent, ShareRow } from '@/components/molecules/ShareContent'

const label = 'Saturday Morning Meditation'
const url = 'https://atlas.example/e/1'

const meta = {
  component: ShareContent,
  args: { country: 'GB', label, url },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ShareContent>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The registration confirmation. Press Share: a browser with a share sheet opens it, and any other
 * opens the region's networks in a popover. Copy link says "Link copied" on the button itself.
 */
export const Default: Story = {}

/** The popover where there is no share sheet: the region's networks, then Copy link. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    // Where a browser has a share sheet, Share opens that instead of the popover.
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })

    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await body.findByRole('button', { name: /^share/i }))
    await expect(await body.findByRole('dialog', { name: /share/i })).toBeVisible()
  },
}

/**
 * Beside the inline map on a class page: Copy link, the region's messaging app, Email, and More,
 * which opens the share sheet or the full popover. Set `country` to UA and it leads with Telegram.
 */
export const Row: Story = {
  render: (args) => <ShareRow {...args} />,
}
