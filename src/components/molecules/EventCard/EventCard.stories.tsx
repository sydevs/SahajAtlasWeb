import type { Meta, StoryObj } from '@storybook/react-vite'

import { EventCard } from '@/components/molecules/EventCard'
import { List } from '@/components/molecules/List'
import { mockEventSlim, mockEventSlimOnline, mockEventVariants } from '@/mocks/events'

const today = mockEventVariants.find((event) => event.id === 121)

const meta = {
  component: EventCard,
  parameters: { frame: 'panel' },
  args: { event: mockEventSlim },
  // A row is an `<li>`, so it is only shown inside the `List` that holds it. The box is static.
  render: (args) =>
    args.boxed ? (
      <EventCard {...args} />
    ) : (
      <List>
        <EventCard {...args} />
      </List>
    ),
} satisfies Meta<typeof EventCard>

export default meta

type Story = StoryObj<typeof meta>

/** A region's page and the search results list their classes as rows, each ending in a chevron. */
export const Default: Story = {}

/** An online class: an Online tag by the title and a hosted-from place line. */
export const Online: Story = { args: { event: { ...mockEventSlimOnline, id: 114 } } }

/** A class meeting later today carries a Today chip. */
export const Today: Story = { args: { event: today } }

/** A search result: the distance from the searched place sits under the address. */
export const WithDistance: Story = {
  args: { event: { ...mockEventSlim, distance: 6 }, searchedPlace: 'Cambridge' },
}

/** The Register and confirmation panels' top: the one class on screen, unlinked, whole title. */
export const Boxed: Story = { args: { boxed: true } }
