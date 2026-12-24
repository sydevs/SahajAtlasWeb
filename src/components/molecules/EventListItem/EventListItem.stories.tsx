import type { Meta, StoryObj } from '@storybook/react-vite'

import { EventListItem } from '@/components/molecules/EventListItem'
import { List } from '@/components/molecules/List'
import { mockEventSlim, mockEventSlimOnline } from '@/mocks/events'

const meta = {
  component: EventListItem,
  // 6 km, so the distance line shows: under 5 km it is dropped as noise.
  args: {
    event: { ...mockEventSlim, distance: 6 },
    searchedPlace: 'Cambridge',
    showDistance: true,
  },
  // A card is an `<li>`, so it is only ever shown inside the `List` that holds it.
  render: (args) => (
    <div className="max-w-md">
      <List>
        <EventListItem {...args} />
      </List>
    </div>
  ),
} satisfies Meta<typeof EventListItem>

export default meta

type Story = StoryObj<typeof meta>

/** A region's page and the search results list their classes as cards, each ending in a chevron. */
export const Default: Story = {}

/** Online: an Online tag by the title and a hosted-from place line, with no distance. */
export const Online: Story = { args: { event: { ...mockEventSlimOnline, id: 114 } } }

/** A course shows its session count as the type chip, and its first session. */
export const Course: Story = {
  args: {
    event: {
      ...mockEventSlim,
      id: 110,
      title: 'Beginners Meditation Course',
      schedule: { ...mockEventSlim.schedule!, endingType: 'count', count: 8 },
    },
  },
}

/** A dateless event carries its contact-the-host line instead of a time. */
export const NoSchedule: Story = { args: { event: { ...mockEventSlim, id: 113, schedule: null } } }
