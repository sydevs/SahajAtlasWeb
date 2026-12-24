import type { Meta, StoryObj } from '@storybook/react-vite'
import type { DisplayableEvent } from '@/hooks/use-event-display'

import { EventChips, type EventChipsProps } from '@/components/molecules/EventChips'
import { useEventDisplay } from '@/hooks/use-event-display'
import { mockEvent, mockEventSlimOnline, mockEventToday } from '@/mocks/events'

// A caller resolves the strings once and hands them down, as EventListItem does. So `strings`
// has no setting of its own: each story picks the event they come from.
function Chips({ event, ...props }: Omit<EventChipsProps, 'strings'> & { event: ChipsEvent }) {
  return <EventChips {...props} strings={useEventDisplay(event)} />
}

type ChipsEvent = DisplayableEvent & { languages: string[] }

const meta = {
  component: EventChips,
  args: { languages: mockEvent.languages, surface: 'page' },
  argTypes: { strings: { control: false } },
  render: (args) => <Chips {...args} event={mockEvent} />,
} satisfies Meta<typeof EventChips>

export default meta

type Story = StoryObj<Omit<EventChipsProps, 'strings'>>

// The same look for another event: the strings are resolved from it.
const forEvent = (event: ChipsEvent, args: Story['args'] = {}): Story => ({
  args: { languages: event.languages, ...args },
  render: (props) => <Chips {...props} event={event} />,
})

/** A class's page: the type is named and every language folds into one chip. */
export const Default: Story = {}

/**
 * A row in a list of classes: the plain weekly-class type is dropped, and the language chip shows
 * only where the class is not held in the viewer's language alone.
 */
export const Card: Story = { args: { surface: 'card', languages: ['fr'] } }

/** A daily online class in French. */
export const Online: Story = forEvent(mockEventSlimOnline)

/** A class meeting today carries a Today chip on its card. */
export const Today: Story = forEvent(mockEventToday, { surface: 'card' })
