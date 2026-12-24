import type { Meta, StoryObj } from '@storybook/react-vite'

import { FilterNotice } from '@/components/organisms/FilterNotice'
import { DEFAULT_FILTERS } from '@/lib/shape'

// The answers are chosen against the backend's demo atlas, so the counts the notice names are real.
const meta = {
  component: FilterNotice,
  args: {
    kind: 'no-match',
    filters: { ...DEFAULT_FILTERS, timeOfDay: ['night'], languages: ['hu'] },
  },
  argTypes: { count: { control: false } },
} satisfies Meta<typeof FilterNotice>

export default meta

type Story = StoryObj<typeof meta>

/** Nothing matches, and removing one answer brings classes back: that removal leads. */
export const Default: Story = {}

/** Nothing matches and no single removal brings any back, so Clear filters is the way out. */
export const NoSingleWayOut: Story = {
  args: {
    filters: {
      ...DEFAULT_FILTERS,
      format: 'online',
      daysOfWeek: [1],
      timeOfDay: ['afternoon'],
      languages: ['it'],
    },
  },
}

/** After a searched place's list, when the filters hide some of its in-person classes. */
export const FiltersHideClasses: Story = {
  args: { kind: 'hidden', count: 4, filters: { ...DEFAULT_FILTERS, daysOfWeek: [2] } },
  argTypes: { count: { control: 'number' } },
}
