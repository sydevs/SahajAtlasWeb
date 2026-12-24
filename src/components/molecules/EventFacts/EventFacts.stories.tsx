import type { Meta, StoryObj } from '@storybook/react-vite'
import type { DisplayableEvent } from '@/hooks/use-event-display'

import { EventFacts, type EventFactsProps } from '@/components/molecules/EventFacts'
import { useEventDisplay } from '@/hooks/use-event-display'
import { mockEvent, mockEventEnded, mockEventOvernight } from '@/mocks/events'

// A caller resolves the strings once and hands them down, as EventListItem does. So `strings` has
// no setting of its own: each story picks the event they come from, at the width the app gives it.
function Facts({
  event,
  ...props
}: Omit<EventFactsProps, 'strings'> & { event: DisplayableEvent }) {
  const strings = useEventDisplay(event)

  return (
    <div className={props.detailed ? 'w-[560px]' : 'w-[336px]'}>
      <EventFacts {...props} strings={strings} />
    </div>
  )
}

const meta = {
  component: EventFacts,
  args: { surface: 'page' },
  argTypes: { strings: { control: false }, distance: { control: 'text' } },
  render: (args) => <Facts {...args} event={mockEvent} />,
} satisfies Meta<typeof EventFacts>

export default meta

type Story = StoryObj<Omit<EventFactsProps, 'strings'>>

// The same look for another event: the strings are resolved from it. A page has no distance
// line, so its control is off.
const forEvent = (event: DisplayableEvent, args: Story['args'] = {}): Story => ({
  args,
  argTypes: { distance: { control: false } },
  render: (props) => <Facts {...props} event={event} />,
})

/** A class's page in a drawer or narrow column. The page has no distance line. */
export const Default: Story = { argTypes: { distance: { control: false } } }

/** A class as a row in a list of results: smaller, with the distance faded under the address. */
export const Card: Story = {
  args: { surface: 'card', distance: '6.2 km away' },
  argTypes: { detailed: { control: false } },
}

/** A class's page beside the inline map, with a page's width to read across. */
export const Detailed: Story = {
  args: { detailed: true },
  argTypes: { distance: { control: false } },
}

/** The add-a-class form reading one fact back before the listing exists: plain text, no copying. */
export const Preview: Story = {
  args: { only: 'where', preview: true },
  argTypes: { distance: { control: false } },
}

/** An online class: the place line names where it is hosted from. */
export const Online: Story = forEvent({ ...mockEvent, eventType: 'online' })

/** A class that runs past midnight: the end time names the next day. */
export const PastMidnight: Story = forEvent(mockEventOvernight)

/** A class that has ended: the place drops out and the date reads as past. */
export const Ended: Story = forEvent(mockEventEnded)
