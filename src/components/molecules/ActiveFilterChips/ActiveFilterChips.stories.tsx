import type { Meta, StoryObj } from '@storybook/react-vite'

import { ActiveFilterChips } from '@/components/molecules/ActiveFilterChips'
import { filtersToParams } from '@/lib/shape'
import { SeedSearchParams } from '@/storybook'

// The filters live in the URL query, which the chips read through `useEventFilters`.
const seededParams = filtersToParams({
  format: 'online',
  cadence: 'WEEKLY',
  daysOfWeek: [1, 3, 5],
  timeOfDay: ['morning', 'afternoon'],
  languages: ['en', 'fr'],
  dateRange: { start: null, end: null },
  region: null,
})

const meta = {
  component: ActiveFilterChips,
  parameters: { frame: 'panel' },
  decorators: [
    (Story) => (
      <SeedSearchParams params={seededParams}>
        <Story />
      </SeedSearchParams>
    ),
  ],
} satisfies Meta<typeof ActiveFilterChips>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The applied filters at the top of the search results, as the app shows them. The day-of-week and
 * language selections each collapse into one chip, and the results list's automatic distance cut
 * has no chip: its own control sits at the foot of the list.
 */
export const Default: Story = {}
