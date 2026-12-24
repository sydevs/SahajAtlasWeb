import type { Meta, StoryObj } from '@storybook/react-vite'

import { Disclosure } from '@/components/atoms/Disclosure'

const meta = {
  component: Disclosure,
  argTypes: { children: { control: false } },
  args: {
    title: 'QR code',
    children: (
      <p className="text-sm text-gray-11">The code is drawn only once this row is opened.</p>
    ),
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Disclosure>

export default meta

type Story = StoryObj<typeof meta>

/** The share options, where the QR code waits behind a row until someone asks for it. */
export const Default: Story = {}

/** A row that is read on arrival starts open. */
export const Open: Story = { args: { defaultOpen: true } }
