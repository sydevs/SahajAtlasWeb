import type { Meta, StoryObj } from '@storybook/react-vite'

import { useArgs } from 'storybook/preview-api'
import { expect, userEvent, within } from 'storybook/test'

import { Select } from '@/components/atoms/Select'
import { OVERLAY_STORY } from '@/storybook'

const meta = {
  component: Select,
  parameters: { frame: 'panel' },
  args: {
    'aria-label': 'Class time',
    placeholder: 'Choose a time…',
    options: [
      { value: 'sat', label: 'Saturday morning' },
      { value: 'sun', label: 'Sunday evening' },
      { value: 'wed', label: 'Wednesday evening' },
    ],
    value: '',
  },
  // The choice goes back to the `value` control, so a pick and the control agree.
  render: function Render(args) {
    const [, updateArgs] = useArgs()

    return <Select {...args} onChange={(value) => updateArgs({ value })} />
  },
} satisfies Meta<typeof Select>

export default meta

type Story = StoryObj<typeof meta>

/** The registration form's choice of a first class. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true, value: 'sat' } }

/** A field that failed its check. */
export const Invalid: Story = { args: { invalid: true } }

/** The listbox, which only a visitor's press can reach. */
export const Open: Story = {
  parameters: { ...OVERLAY_STORY },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await body.findByRole('combobox', { name: 'Class time' }))
    await expect(await body.findByRole('option', { name: 'Sunday evening' })).toBeVisible()
  },
}
