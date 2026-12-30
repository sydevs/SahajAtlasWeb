import type { Meta, StoryObj } from '@storybook/react-vite'

import { EventsList } from '@/components/organisms/EventsList/EventsList'
import { indexRegions } from '@/lib/shape/hierarchy'
import { placeAncestry } from '@/lib/shape/place-line'
import { mockEventSlim, mockEventSlimList } from '@/mocks/events'
import { mockRegionNodes } from '@/mocks/regions'

// The class's region and every region above it, as the feed's shaping attaches them.
const ancestry = placeAncestry(indexRegions(mockRegionNodes), mockEventSlim.region.id)

const placed = mockEventSlimList.map((event) => ({ ...event, ancestry }))

const meta = {
  component: EventsList,
  args: { events: placed.map((event) => ({ ...event, distance: undefined })) },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventsList>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/**
 * Search results: each class carries its distance, which its card writes from the searched
 * place. The name is only for that line; the search itself ran on the place's point.
 */
export const SearchedPlace: Story = { args: { events: placed, searchedPlace: 'Ely' } }

/** On Cambridge's own page: each card's place line leaves out Cambridge and all above it. */
export const ListedUnder: Story = { args: { listedUnder: 8001 } }
