import type { Meta, StoryObj } from '@storybook/react-vite'

import { Switch } from '@/components/atoms/Switch'

const meta = {
  component: Switch,
  args: { children: 'Show my contact details', color: 'primary', size: 'md' },
  argTypes: { children: { control: 'text' } },
} satisfies Meta<typeof Switch>

export default meta

type Story = StoryObj<typeof meta>

/** The add-a-class form's contact toggle: switching it on shows the fields at once. */
export const Default: Story = {}

/** A filter in use but switched off: the empty track is tinted, so it still reads as set. */
export const Highlighted: Story = { args: { highlight: true } }

export const Disabled: Story = { args: { disabled: true, defaultChecked: true } }
