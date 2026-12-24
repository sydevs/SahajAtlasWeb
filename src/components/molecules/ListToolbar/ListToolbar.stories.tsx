import type { Meta, StoryObj } from '@storybook/react-vite'

import { Funnel } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { ListToolbar } from '@/components/molecules/ListToolbar'

// A stand-in for the search view's Filters button, which drives the drawer stack.
const meta = {
  component: ListToolbar,
  args: {
    children: (
      <Button size="sm" variant="ghost">
        <Funnel size={18} />
        Filters
      </Button>
    ),
  },
  // The slot holds an element, so it has no setting.
  argTypes: { children: { control: false } },
  decorators: [
    (Story) => (
      <div className="w-full max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ListToolbar>

export default meta

type Story = StoryObj<typeof meta>

/** The search view's controls row: the Filters button at the start. */
export const Default: Story = {}
