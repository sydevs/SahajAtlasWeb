import type { Meta, StoryObj } from '@storybook/react-vite'
import type { Event } from '@/types'
import type { EventActionsProps } from '@/components/molecules/EventActions/EventActions'

import { useEffect } from 'react'

import { EventActions } from '@/components/molecules/EventActions'
import { useApproxLocation } from '@/config/store'
import { mockEvent } from '@/mocks/events'
import { OWN_FRAME_STORY } from '@/storybook'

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

// The panel frame is 384px, so `px-6` gives the 336px content box. 272px is a 320px phone's sheet
// less its gutters. The row must fit its set on one line at both, never wrapping.
function Panel({
  event,
  unshared,
  country,
  narrow = false,
}: EventActionsProps & { country?: string; narrow?: boolean }) {
  // The popover's networks order themselves from the viewer's country (`useViewerCountry`).
  useEffect(() => {
    useApproxLocation.setState({ location: country ? { countryCode: country } : null })
  }, [country])

  return (
    <div className={`${narrow ? 'mx-auto w-[272px]' : 'px-6'} py-3`}>
      <EventActions event={event} unshared={unshared} />
    </div>
  )
}

const meta = {
  component: EventActions,
  args: { event: mockEvent },
  parameters: { frame: 'panel', ...OWN_FRAME_STORY },
  render: (args) => <Panel {...args} />,
} satisfies Meta<typeof EventActions>

export default meta

type Story = StoryObj<typeof meta>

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
