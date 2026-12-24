import type { Meta, StoryObj } from '@storybook/react-vite'

import { ToggleGroup, ToggleGroupItem } from '@/components/atoms/ToggleGroup/ToggleGroup'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const days = WEEKDAYS.map((day, index) => (
  <ToggleGroupItem key={index} aria-label={`Day ${index + 1}`} value={String(index + 1)}>
    {day}
  </ToggleGroupItem>
))

const formats = (
  <>
    <ToggleGroupItem value="any">Any</ToggleGroupItem>
    <ToggleGroupItem value="offline">In person</ToggleGroupItem>
    <ToggleGroupItem value="online">Online</ToggleGroupItem>
  </>
)

const meta = {
  component: ToggleGroup,
  args: {
    'aria-label': 'Format',
    type: 'single',
    joined: true,
    size: 'sm',
    defaultValue: 'any',
    children: formats,
  },
  argTypes: { children: { control: false }, value: { control: false } },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ToggleGroup>

export default meta

type Story = StoryObj<typeof meta>

/** The filters' Format row: one choice among a few, as a joined segmented control. */
export const Default: Story = {}

/** The add-a-class form's "How often?": three equal choices, one always chosen. */
export const Required: Story = {
  args: {
    'aria-label': 'How often?',
    required: true,
    size: 'md',
    defaultValue: 'weekly',
    className: 'grid grid-cols-3',
    children: (
      <>
        <ToggleGroupItem value="weekly">Every week</ToggleGroupItem>
        <ToggleGroupItem value="monthly">Every month</ToggleGroupItem>
        <ToggleGroupItem value="once">Just once</ToggleGroupItem>
      </>
    ),
  },
}

/** The weekday picker: any number of days, here with an error. */
export const Weekdays: Story = {
  args: {
    'aria-label': 'Days',
    type: 'multiple',
    joined: false,
    isInvalid: true,
    'aria-describedby': 'days-error',
    defaultValue: ['1', '3'],
    children: days,
  },
  render: (args) => (
    <div className="flex flex-col gap-1">
      <ToggleGroup {...args} />
      <p className="text-sm text-danger-11" id="days-error">
        Pick at least three days.
      </p>
    </div>
  ),
}
