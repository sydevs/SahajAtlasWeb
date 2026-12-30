import type { Meta, StoryObj } from '@storybook/react-vite'

import { Switch } from '@/components/atoms/Switch'

const meta = {
  component: Switch,
  args: { children: 'Show my contact details', checked: false },
} satisfies Meta<typeof Switch>

export default meta

type Story = StoryObj<typeof meta>

/** The add-a-class form's contact toggle: switching it on shows the fields at once. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true, checked: true } }

/** A switch the form needs on, left off. */
export const Invalid: Story = { args: { invalid: true } }
