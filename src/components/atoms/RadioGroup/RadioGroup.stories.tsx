import type { Meta, StoryObj } from '@storybook/react-vite'

import { useArgs } from 'storybook/preview-api'
import { MapPin, Monitor } from 'lucide-react'

import { RadioGroup } from '@/components/atoms/RadioGroup'

const meta = {
  component: RadioGroup,
  parameters: { frame: 'panel' },
  args: {
    'aria-label': 'Pick a date',
    options: [
      { value: 'a', label: 'This week — Wed, Jul 29' },
      { value: 'b', label: 'Next week — Wed, Aug 5' },
      { value: 'c', label: 'In 2 weeks — Wed, Aug 12' },
    ],
    value: 'a',
  },
  // The chosen value goes back to the `value` control, so a click and the control agree.
  render: function Render(args) {
    const [, updateArgs] = useArgs()

    return <RadioGroup {...args} onChange={(value) => updateArgs({ value })} />
  },
} satisfies Meta<typeof RadioGroup>

export default meta

type Story = StoryObj<typeof meta>

/** The registration form's choice of which date to attend. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true } }

/** An unanswered question after a failed check. */
export const Invalid: Story = { args: { invalid: true, value: '' } }

/** The add-a-class form's question: each answer has an icon and a line saying what it means. */
export const WithHints: Story = {
  args: {
    'aria-label': 'Where does the class take place?',
    options: [
      { value: 'offline', label: 'In person', hint: 'At a venue', icon: MapPin },
      { value: 'online', label: 'Online', hint: 'Zoom or similar', icon: Monitor },
    ],
    value: 'offline',
  },
}
