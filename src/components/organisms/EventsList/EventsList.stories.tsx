import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'

import { EventsList, type EventsListProps } from '@/components/organisms/EventsList/EventsList'
import { LoadMore } from '@/components/organisms/EventsList/LoadMore'
import { mockEventSlimList } from '@/mocks/events'

const meta = {
  component: EventsList,
  args: { events: mockEventSlimList, showDistance: true },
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

// The first rows of a long list, over the foot DynamicEventsList puts under it. `auto` stays off
// everywhere: armed, the observer would fire as the control scrolled into view.
function PagedList({ children, ...args }: EventsListProps & { children: ReactNode }) {
  return (
    <>
      <EventsList {...args} events={args.events.slice(0, 3)} />
      {children}
    </>
  )
}

export const Default: Story = {}

/**
 * The first rows of a long list, with the press that reveals the next page under them. The list is
 * presentational; DynamicEventsList fetches by coordinates and decides which reveal is on offer.
 */
export const PagingMore: Story = {
  render: (args) => (
    <PagedList {...args}>
      <LoadMore announce={false} more="more" shown={25} total={137} onReveal={() => {}} />
    </PagedList>
  ),
}

/**
 * Nearby matches are exhausted. The list's only distance affordance, never fired automatically:
 * reaching past the boundary is a decision, so it reads as "nearby events have run out" and not as
 * the list simply ending.
 */
export const PagingFarther: Story = {
  render: (args) => (
    <PagedList {...args}>
      <LoadMore announce more="farther" shown={72} total={330} onReveal={() => {}} />
    </PagedList>
  ),
}

/**
 * Mid-reveal. Every match is already in memory, but a page of cards is real work, so the control
 * spins and stops taking presses until it lands.
 */
export const PagingLoading: Story = {
  render: (args) => (
    <PagedList {...args}>
      <LoadMore announce loading more="more" shown={50} total={137} onReveal={() => {}} />
    </PagedList>
  ),
}

/**
 * Everything revealed: the button is gone and only the visually hidden announcement remains, so
 * the foot takes no vertical space.
 */
export const PagingFullyRevealed: Story = {
  render: (args) => (
    <PagedList {...args}>
      <LoadMore announce more={null} shown={330} total={330} onReveal={() => {}} />
    </PagedList>
  ),
}
