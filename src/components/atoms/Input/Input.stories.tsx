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

/** The registration form's email field after a failed check, its error text read by `aria-describedby`. */
export const Invalid: Story = {
  args: {
    invalid: true,
    'aria-describedby': 'email-error',
    'aria-label': 'Email',
    defaultValue: 'not-an-email',
    type: 'email',
  },
  render: (args) => (
    <div className="flex flex-col gap-1">
      <Input {...args} />
      <p className="text-sm text-danger-11" id="email-error">
        Enter a valid email address.
      </p>
    </div>
  ),
}

/** The start date of a class a visitor is proposing. */
export const Date: Story = {
  args: { 'aria-label': 'Start date', placeholder: undefined, type: 'date' },
}
