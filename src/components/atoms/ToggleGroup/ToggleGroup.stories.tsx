import type { Meta, StoryObj } from '@storybook/react-vite'

import { ToggleGroup } from '@/components/atoms/ToggleGroup'
import { weekdayNames } from '@/lib/time'

const meta = {
  component: ToggleGroup,
  args: {
    'aria-label': 'Format',
    type: 'single',
    options: [
      { value: 'any', label: 'Any' },
      { value: 'offline', label: 'In person' },
      { value: 'online', label: 'Online' },
    ],
    value: 'any',
  },
} satisfies Meta<typeof ToggleGroup>

export default meta

type Story = StoryObj<typeof meta>

/** The filters' Format row: one choice among a few. */
export const Default: Story = {}

export const Disabled: Story = { args: { disabled: true } }

/** An unanswered question after a failed check. */
export const Invalid: Story = { args: { invalid: true, value: '' } }

/**
 * Several choices at once: the weekday row of the filters and the add-a-class form, where any
 * number of days can be on, each named in full by its tooltip. `proportional` gives each day the
 * width its name needs, so Polish's "niedz." keeps its margins beside "pt.".
 */
export const Weekdays: Story = {
  parameters: { frame: 'panel' },
  args: {
    'aria-label': 'Days',
    type: 'multiple',
    joined: true,
    proportional: true,
    size: 'md',
    options: weekdayNames('pl', 'short').map((day, index) => ({
      value: String(index + 1),
      label: day,
      title: weekdayNames('pl')[index],
    })),
    value: ['1', '3'],
  },
}

/**
 * One choice drawn as a single segmented bar: the add-a-class form's "How often?" and the
 * calendar's Month and Week switch. `joined` merges the items into one bar, and `proportional`
 * keeps the longest answer whole rather than cutting it to an equal share.
 */
export const Segmented: Story = {
  args: {
    'aria-label': 'How often?',
    joined: true,
    proportional: true,
    size: 'md',
    options: [
      { value: 'weekly', label: 'Every week' },
      { value: 'monthly', label: 'Every month' },
      { value: 'once', label: 'Just once' },
    ],
    value: 'weekly',
  },
}
