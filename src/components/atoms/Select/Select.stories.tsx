import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, within } from 'storybook/test'

import { Select, SelectItem } from '@/components/atoms/Select/Select'

const options = [
  { value: 'sat', label: 'Saturday morning' },
  { value: 'sun', label: 'Sunday evening' },
  { value: 'wed', label: 'Wednesday evening' },
]

const items = options.map((o) => (
  <SelectItem key={o.value} value={o.value}>
    {o.label}
  </SelectItem>
))

const meta = {
  component: Select,
  argTypes: { children: { control: false } },
  args: { 'aria-label': 'Class time', placeholder: 'Choose a time…', children: items },
  decorators: [
    (Story) => (
      <div className="w-full max-w-xs">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** A form field after a choice, or with its starting value. */
export const Chosen: Story = { args: { defaultValue: 'sat' } }

/** A field that failed its check. */
export const Invalid: Story = { args: { isInvalid: true, defaultValue: 'sat' } }

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await body.findByRole('combobox', { name: 'Class time' }))
    await expect(await body.findByRole('option', { name: 'Sunday evening' })).toBeVisible()
  },
}
