import type { Meta, StoryObj } from '@storybook/react-vite'

import { Textarea } from '@/components/atoms/Textarea'

// Every example carries its own `aria-label`: the atom renders a bare `<textarea>` and takes its
// name from the caller, and the accessibility gate reads these pages (#432).
const meta = {
  component: Textarea,
  parameters: { frame: 'panel' },
  args: { 'aria-label': 'What went wrong?', placeholder: 'What went wrong?', rows: 4 },
} satisfies Meta<typeof Textarea>

export default meta

type Story = StoryObj<typeof meta>

/** The report-an-issue form's details field. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true, defaultValue: 'The map did not load.' } }

/** The field after a failed check. */
export const Invalid: Story = { args: { invalid: true, defaultValue: 'Too short' } }
