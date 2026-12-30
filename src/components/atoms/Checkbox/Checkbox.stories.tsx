import type { Meta, StoryObj } from '@storybook/react-vite'

import { Checkbox } from '@/components/atoms/Checkbox'

const meta = {
  component: Checkbox,
  args: { children: 'Keep me informed about upcoming events and news', checked: false },
} satisfies Meta<typeof Checkbox>

export default meta

type Story = StoryObj<typeof meta>

/** The registration form's opt-in, last before the privacy note. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true, checked: true } }

/** A required box the visitor left unticked. */
export const Invalid: Story = { args: { invalid: true, children: 'I accept the terms' } }
