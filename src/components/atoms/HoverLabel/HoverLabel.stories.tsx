import type { Meta, StoryObj } from '@storybook/react-vite'

import { LocateFixed } from 'lucide-react'

import { HoverLabel } from '@/components/atoms/HoverLabel'

const meta = {
  component: HoverLabel,
  args: {
    text: 'Find my location',
    icon: LocateFixed,
    iconSize: 20,
    color: 'neutral',
    variant: 'floating',
    size: 'md',
  },
  argTypes: { icon: { control: false } },
  decorators: [
    (Story) => (
      <div className="py-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HoverLabel>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The map's floating controls. Hover the button, or Tab to it: the label opens leftward from the
 * right-hand column, and rightward from the left edge, where it has no room on the left.
 */
export const Default: Story = {}
