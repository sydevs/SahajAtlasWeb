import type { Meta, StoryObj } from '@storybook/react-vite'

import { Disclosure } from '@/components/atoms/Disclosure'

const meta = {
  component: Disclosure,
  // It fills its container in the app, so it is drawn at the side panel's width.
  parameters: { frame: 'panel' },
  args: {
    title: 'QR code',
    children: (
      <p className="text-sm text-gray-11">The code is drawn only once this row is opened.</p>
    ),
  },
} satisfies Meta<typeof Disclosure>

export default meta

type Story = StoryObj<typeof meta>

/** The share options, where the QR code waits behind a row until someone asks for it. */
export const Default: Story = {}
