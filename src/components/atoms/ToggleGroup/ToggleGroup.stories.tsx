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
 * Several choices at once: the add-a-class form's weekday picker, where any number of days can
 * be on, each named in full by its tooltip. Seven equal columns across the panel, since seven
 * pills at their natural width fall under the tap floor on a phone.
 */
export const Weekdays: Story = {
  parameters: { frame: 'panel' },
  args: {
    'aria-label': 'Days',
    type: 'multiple',
    joined: true,
    className: 'grid grid-cols-7',
    itemClassName: 'min-w-0 px-0 pointer-coarse:min-w-0',
    options: weekdayNames('en', 'short').map((day, index) => ({
      value: String(index + 1),
      label: day,
      title: weekdayNames('en')[index],
    })),
    value: ['1', '3'],
  },
}

/**
 * One choice drawn as a single segmented bar: the add-a-class form's "How often?" and the
 * calendar's Month and Week switch. `joined` merges the items into one bar.
 */
export const Segmented: Story = {
  args: {
    'aria-label': 'How often?',
    joined: true,
    size: 'md',
    className: 'grid grid-cols-3',
    options: [
      { value: 'weekly', label: 'Every week' },
      { value: 'monthly', label: 'Every month' },
      { value: 'once', label: 'Just once' },
    ],
    value: 'weekly',
  },
}
