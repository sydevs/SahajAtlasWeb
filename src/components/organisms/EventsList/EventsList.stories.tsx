import type { Meta, StoryObj } from '@storybook/react-vite'

import { EventsList } from '@/components/organisms/EventsList/EventsList'
import { mockEventSlimList } from '@/mocks/events'

// The class's region and every region above it, as the feed's shaping attaches them.
const ancestry = [
  { id: 8001, level: 'city', name: 'Cambridge' },
  { id: 8000, level: 'region', name: 'Cambridgeshire' },
  { id: 80, level: 'country', name: 'United Kingdom', isoCode: 'GB' },
] as const

const placed = mockEventSlimList.map((event) => ({ ...event, ancestry: [...ancestry] }))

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
