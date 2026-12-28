import type { Meta, StoryObj } from '@storybook/react-vite'

import { ErrorFallback } from '@/components/organisms/Fallbacks/ErrorFallback'

const meta = {
  component: ErrorFallback,
  args: { error: new Error('boom'), resetErrorBoundary: () => {} },
  render: (args) => (
    <div className="h-80 w-full">
      <ErrorFallback {...args} />
    </div>
  ),
} satisfies Meta<typeof ErrorFallback>

export default meta

type Story = StoryObj<typeof meta>

/** A failed boot, in the middle of the widget's own box: Try again, then a report. */
export const Default: Story = {}
