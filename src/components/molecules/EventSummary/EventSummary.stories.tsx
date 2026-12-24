import type { Meta, StoryObj } from '@storybook/react-vite'
import type { EventSummaryProps } from '@/components/molecules/EventSummary'

import { EventSummary } from '@/components/molecules/EventSummary'
import { useEventDisplay } from '@/hooks/use-event-display'
import { mockEvent, mockEventSlimOnline, mockEventToday } from '@/mocks/events'

// The parent resolves the display once and hands it down; this stands in for that parent. So
// `strings` has no setting of its own: it follows the `event` setting.
function Summary(props: Omit<EventSummaryProps, 'strings'>) {
  return (
    <div className="max-w-md">
      <EventSummary {...props} strings={useEventDisplay(props.event)} />
    </div>
  )
}

const meta = {
  component: EventSummary,
  args: { event: mockEvent },
  argTypes: { strings: { control: false }, distance: { control: 'text' } },
  render: (args) => <Summary {...args} />,
} satisfies Meta<typeof EventSummary>

export default meta

type Story = StoryObj<Omit<EventSummaryProps, 'strings'>>

/** A list row's body: the title is clamped to two lines so rows stay even. */
export const Default: Story = {}

/** An online class in a list: an Online tag by the title and a hosted-from place line. */
export const Online: Story = { args: { event: mockEventSlimOnline } }

/** A search result: the distance from the searched place sits under the address. */
export const WithDistance: Story = { args: { distance: '3.6 km from Cambridge' } }

/**
 * The Register panel's top: the one class on screen, boxed, so its whole title shows. A class
 * meeting today carries its Today chip.
 */
export const Boxed: Story = { args: { boxed: true, event: mockEventToday } }

/**
 * The confirmation after signing up: the form asked which date and this names the one chosen, so
 * the faded second lines drop.
 */
export const Confirmation: Story = {
  args: { boxed: true, hideSubtext: true, event: mockEventSlimOnline },
}
