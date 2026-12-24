import type { Meta, StoryObj } from '@storybook/react-vite'

import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { Menu } from '@/components/atoms/Menu'

const meta = {
  component: Menu,
  argTypes: { children: { control: false } },
  args: {
    rows: 'inline',
    children: (
      <>
        <Menu.Trigger asChild>
          <Button color="secondary" variant="flat">
            Directions
            <ChevronDown size={16} />
          </Button>
        </Menu.Trigger>
        <Menu.Content align="start">
          <Menu.Item>Google Maps</Menu.Item>
          <Menu.Item>Apple Maps</Menu.Item>
          <Menu.Item>Waze</Menu.Item>
        </Menu.Content>
      </>
    ),
  },
} satisfies Meta<typeof Menu>

export default meta

type Story = StoryObj<typeof meta>

/** An event's directions menu: a column of map link-outs. */
export const Default: Story = {}

/** The calendar menu: rows carry a sub-label, under a label naming the class. */
export const Stacked: Story = {
  args: {
    rows: 'stacked',
    children: (
      <>
        <Menu.Trigger asChild>
          <Button color="secondary" variant="flat">
            Add to calendar
            <ChevronDown size={16} />
          </Button>
        </Menu.Trigger>
        <Menu.Content align="start">
          <Menu.Label>Priya’s class</Menu.Label>
          <Menu.Item>Google Calendar</Menu.Item>
          <Menu.Item>Outlook.com</Menu.Item>
          <Menu.Item>
            <span>Download .ics</span>
            <span className="text-xs text-gray-11">Apple Calendar and everything else</span>
          </Menu.Item>
        </Menu.Content>
      </>
    ),
  },
}

/** The menu already open. */
export const Open: Story = { args: { defaultOpen: true } }
