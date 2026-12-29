import type { Meta, StoryObj } from '@storybook/react-vite'

import { Input } from '@/components/atoms/Input'

// Every example carries its own `aria-label`: the atom renders a bare `<input>` and takes its
// name from the caller, and the accessibility gate reads these pages (#432).
const meta = {
  component: Input,
  parameters: { frame: 'panel' },
  args: { 'aria-label': 'Your name', placeholder: 'Your name', autoComplete: 'name' },
} satisfies Meta<typeof Input>

export default meta

type Story = StoryObj<typeof meta>

/** The registration form's name field. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true, defaultValue: 'Anna Berg' } }

/** The registration form's email field after a failed check. */
export const Invalid: Story = {
  args: { invalid: true, 'aria-label': 'Email', defaultValue: 'not-an-email', type: 'email' },
}

/** The start date of a class a visitor is proposing. */
export const Date: Story = {
  args: { 'aria-label': 'Start date', placeholder: undefined, type: 'date' },
}
