import type { Meta, StoryObj } from '@storybook/react-vite'

import { EventFacts, EventWhen, EventWhere } from '@/components/molecules/EventFacts'
import { mockEvent, mockEventEnded, mockEventOvernight } from '@/mocks/events'

const meta = {
  component: EventFacts,
  args: { event: mockEvent },
  // At the width the app gives the facts: a drawer's column, or a page's beside the inline map.
  render: (args) => (
    <div className={args.wide ? 'w-[560px]' : 'w-[336px]'}>
      <EventFacts {...args} />
    </div>
  ),
} satisfies Meta<typeof EventFacts>

export default meta

type Story = StoryObj<typeof meta>

/** A class's page in a drawer or narrow column. */
export const Default: Story = {}

/** A class's page beside the inline map, with a page's width to read across, and its cost line. */
export const Wide: Story = { args: { wide: true } }

/** An online class: the place line names where it is hosted from. */
export const Online: Story = { args: { event: { ...mockEvent, eventType: 'online' } } }

/** A class that runs past midnight: the end time names the next day. */
export const PastMidnight: Story = { args: { event: mockEventOvernight } }

/** A class that has ended: the place drops out and the date reads as past. */
export const Ended: Story = { args: { event: mockEventEnded } }

/**
 * The add-a-class form reads one fact back before the listing exists, with `EventWhen` and
 * `EventWhere` alone. The address copies there as on the class page.
 */
export const OneFact: Story = {
  render: ({ event }) => (
    <div className="flex w-[336px] flex-col gap-3">
      <EventWhen event={event} />
      <EventWhere event={event} />
    </div>
  ),
}
