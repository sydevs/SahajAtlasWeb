import type { Meta, StoryObj } from '@storybook/react-vite'

import { useArgs } from 'storybook/preview-api'

import { Checkbox } from '@/components/atoms/Checkbox'

const meta = {
  component: Checkbox,
  args: { children: 'Keep me informed about upcoming events and news', checked: false },
  // The new state goes back to the `checked` control, so a click and the control agree.
  render: function Render(args) {
    const [, updateArgs] = useArgs()

    return <Checkbox {...args} onChange={(checked) => updateArgs({ checked })} />
  },
} satisfies Meta<typeof Checkbox>

export default meta

type Story = StoryObj<typeof meta>

/** The registration form's opt-in, last before the privacy note. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true, checked: true } }

/** A required box the visitor left unticked. */
export const Invalid: Story = { args: { invalid: true, children: 'I accept the terms' } }
