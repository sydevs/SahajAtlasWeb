import type { Meta, StoryObj } from '@storybook/react-vite'

import {
  FilterNotice,
  type FilterNoticeProps,
} from '@/components/organisms/FilterNotice/FilterNotice'
import { DEFAULT_FILTERS, type EventFilters, filtersToParams } from '@/lib/shape'
import { SeedSearchParams } from '@/storybook'

// The notice reads the filters from the URL, so each story seeds its answers there. They are
// chosen against the backend's demo atlas, so the counts the notice names are real.
const answers = (filters: Partial<EventFilters>) => ({
  answers: filtersToParams({ ...DEFAULT_FILTERS, ...filters }),
})

const meta: Meta<FilterNoticeProps> = {
  component: FilterNotice,
  args: { kind: 'no-match' },
  argTypes: { count: { control: false } },
  parameters: answers({ timeOfDay: ['night'], languages: ['hu'] }),
  decorators: [
    (Story, { parameters }) => (
      <SeedSearchParams params={parameters.answers as URLSearchParams}>
        <Story />
      </SeedSearchParams>
    ),
  ],
}

export default meta

type Story = StoryObj<FilterNoticeProps>

/** Nothing matches, and removing one answer brings classes back: that removal leads. */
export const Default: Story = {}

/** Nothing matches and no single removal brings any back, so Clear filters is the way out. */
export const NoSingleWayOut: Story = {
  parameters: answers({
    format: 'online',
    daysOfWeek: [1],
    timeOfDay: ['afternoon'],
    languages: ['it'],
  }),
}

/** After a searched place's list, when the filters hide some of its in-person classes. */
export const FiltersHideClasses: Story = {
  args: { kind: 'hidden', count: 4 },
  argTypes: { count: { control: 'number' } },
  parameters: answers({ daysOfWeek: [2] }),
}
