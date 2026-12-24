import type { Meta, StoryObj } from '@storybook/react-vite'
import type { Event } from '@/types'
import type { EventActionsProps } from '@/components/molecules/EventActions/EventActions'

import { useEffect } from 'react'

import { EventActions } from '@/components/molecules/EventActions'
import { useApproxLocation } from '@/config/store'
import { useEventDisplay } from '@/hooks/use-event-display'
import { mockEvent } from '@/mocks/events'

// Share opens the device's sheet where there is one, as in Safari, so the examples drop it to show
// the networks' popover everywhere. Scoped to Storybook; the shipped widget never imports a story.
try {
  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
  }
} catch {
  // Not overridable here — the popover still opens once the native call fails.
}

const online: Event = { ...mockEvent, id: 201, eventType: 'online' }
const inactive: Event = { ...mockEvent, id: 204, inactive: true }

// The drawer panel is about 384px wide, with a 24px gutter, so its content box is about 336px:
// the default width here. 272px is a 320px phone's sheet less its gutters. The row must fit its
// set on one line at both, never wrapping.
function Panel({
  event,
  share,
  country,
  narrow = false,
}: Omit<EventActionsProps, 'strings'> & { country?: string; narrow?: boolean }) {
  // The parent resolves the display once and hands it down, so `strings` has no setting of its own.
  const strings = useEventDisplay(event)

  // The popover's networks order themselves from the viewer's country (`useViewerCountry`).
  useEffect(() => {
    useApproxLocation.setState({ location: country ? { countryCode: country } : null })
  }, [country])

  return (
    <div className={`${narrow ? 'w-[272px]' : 'w-[336px]'} py-3`}>
      <EventActions event={event} share={share} strings={strings} />
    </div>
  )
}

const meta = {
  component: EventActions,
  args: { event: mockEvent, share: true },
  argTypes: { strings: { control: false } },
  render: (args) => <Panel {...args} />,
} satisfies Meta<typeof EventActions>

export default meta

type Story = StoryObj<Omit<EventActionsProps, 'strings'>>

/**
 * The full set (Directions, Website, Contact, Share) on one line. Directions opens a menu of map
 * services and Contact a menu with the host's number, WhatsApp and Copy number. Share opens the
 * region's networks and Copy link in a popover.
 */
export const Default: Story = {}

/** An online class: no Directions, since there is no venue to route to. */
export const Online: Story = { args: { event: online } }

/** A listing that is not running: no Register exists, so Contact leads. */
export const Inactive: Story = { args: { event: inactive } }

/**
 * A 320px phone's sheet: four labels do not fit one line, so every icon sits above its label.
 */
export const Narrow: Story = { render: (args) => <Panel {...args} narrow /> }

/**
 * A viewer in India: the Share popover's networks and the Directions menu reorder for the viewer's
 * country. Open each one.
 */
export const ViewerInIndia: Story = { render: (args) => <Panel {...args} country="IN" /> }
