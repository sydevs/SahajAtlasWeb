import type { Meta, StoryObj } from '@storybook/react-vite'

import { useArgs } from 'storybook/preview-api'
import { ClipboardList, ExternalLink, MapPin, Monitor } from 'lucide-react'

import { RadioGroup, type RadioOption } from '@/components/atoms/RadioGroup/RadioGroup'

const options: RadioOption[] = [
  { value: 'a', label: 'This week — Wed, Jul 29' },
  { value: 'b', label: 'Next week — Wed, Aug 5' },
  { value: 'c', label: 'In 2 weeks — Wed, Aug 12' },
]

const places: RadioOption[] = [
  { value: 'offline', label: 'In person', hint: 'At a venue', icon: MapPin },
  { value: 'online', label: 'Online', hint: 'Zoom or similar', icon: Monitor },
]

const signups: RadioOption[] = [
  {
    value: 'here',
    label: 'On the class’s page',
    hint: 'People fill in a short form there.',
    icon: ClipboardList,
  },
  {
    value: 'elsewhere',
    label: 'On Meetup or another site',
    hint: 'We’ll ask our admins to link the button to your page.',
    icon: ExternalLink,
  },
]

const meta = {
  component: RadioGroup,
  args: { name: 'week', 'aria-label': 'Pick a date', options, value: 'a', onChange: () => {} },
  decorators: [
    (Story) => (
      <div className="w-full max-w-sm">
        <Story />
      </div>
    ),
  ],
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

/** The add-a-class form's question: two choice cards side by side. */
export const ChoiceCards: Story = {
  args: {
    name: 'place',
    'aria-label': 'Where does the class take place?',
    className: 'grid grid-cols-2',
    options: places,
    value: 'offline',
  },
}

/** A question whose answers need a sentence each, stacked. */
export const StackedCards: Story = {
  args: {
    name: 'signup',
    'aria-label': 'How do people sign up?',
    options: signups,
    value: 'elsewhere',
  },
}

/** An unanswered question after a failed check. */
export const Invalid: Story = {
  args: { name: 'invalid', isInvalid: true, value: '' },
}
