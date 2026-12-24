import type { Meta, StoryObj } from '@storybook/react-vite'

import { Checkbox } from '@/components/atoms/Checkbox'

const meta = {
  component: Checkbox,
  args: {
    children: 'Keep me informed about upcoming events and news',
    color: 'primary',
    size: 'md',
  },
  argTypes: { children: { control: 'text' } },
} satisfies Meta<typeof Checkbox>

export default meta

type Story = StoryObj<typeof meta>

/** The registration form's opt-in, last before the privacy note. */
export const Default: Story = {}

/** A required box the visitor left unticked. */
export const Invalid: Story = { args: { isInvalid: true, children: 'I accept the terms' } }

/** A filter option in use but unticked: the empty box is tinted, so it still reads as set. */
export const Highlighted: Story = { args: { highlight: true } }

export const Disabled: Story = { args: { disabled: true, defaultChecked: true } }
