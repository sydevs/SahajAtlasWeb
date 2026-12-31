import type { Meta, StoryObj } from '@storybook/react-vite'

import { CalendarPlus, ChevronDown, MessageCircle, Navigation, Phone } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { Menu } from '@/components/atoms/Menu'
import { OWN_FRAME_STORY } from '@/storybook'

const meta = {
  component: Menu,
  args: {
    children: (
      <>
        <Menu.Trigger asChild>
          <Button color="secondary" icon={Navigation} variant="flat">
            Directions
          </Button>
        </Menu.Trigger>
        <Menu.Content align="start">
          <Menu.Item external href="https://www.google.com/maps/dir/?api=1&destination=51.5,-0.12">
            Google Maps
          </Menu.Item>
          <Menu.Item external href="https://maps.apple.com/?daddr=51.5,-0.12">
            Apple Maps
          </Menu.Item>
          <Menu.Item external href="https://www.openstreetmap.org/directions?route=%3B51.5%2C-0.12">
            OpenStreetMap
          </Menu.Item>
        </Menu.Content>
      </>
    ),
  },
} satisfies Meta<typeof Menu>

export default meta

type Story = StoryObj<typeof meta>

/** An event's directions menu: a column of map link-outs, each a link that draws no arrow. */
export const Default: Story = {}

/** The calendar menu: a label naming the class over the rows, the last of which downloads. */
export const Calendar: Story = {
  args: {
    children: (
      <>
        <Menu.Trigger asChild>
          <Button className="w-full" color="secondary" icon={CalendarPlus} variant="flat">
            Add to calendar
            <ChevronDown size={16} />
          </Button>
        </Menu.Trigger>
        <Menu.Content align="start">
          <Menu.Label>Priya’s class</Menu.Label>
          <Menu.Item external href="https://calendar.google.com/calendar/render?action=TEMPLATE">
            Google Calendar
          </Menu.Item>
          <Menu.Item external href="https://outlook.live.com/calendar/0/deeplink/compose">
            Outlook.com
          </Menu.Item>
          <Menu.Item>Download .ics</Menu.Item>
        </Menu.Content>
      </>
    ),
  },
}

/** A contact menu: each row leads with the glyph that names its channel. */
export const Contact: Story = {
  args: {
    children: (
      <>
        <Menu.Trigger asChild>
          <Button color="secondary" icon={Phone} variant="flat">
            Contact
          </Button>
        </Menu.Trigger>
        <Menu.Content align="start">
          <Menu.Label>Priya</Menu.Label>
          <Menu.Item href="tel:+441234567890" icon={Phone}>
            Call
          </Menu.Item>
          <Menu.Item external href="https://wa.me/441234567890" icon={MessageCircle}>
            WhatsApp
          </Menu.Item>
        </Menu.Content>
      </>
    ),
  },
}

/** The menu already open. */
export const Open: Story = { parameters: OWN_FRAME_STORY, args: { defaultOpen: true } }
