import type { Meta, StoryObj } from '@storybook/react-vite'

import { CalendarClock, Plus } from 'lucide-react'
import { fn } from 'storybook/test'

import { MeditateFigure } from '@/components/atoms/Icons'
import { List } from '@/components/molecules/List'
import { ListItem } from '@/components/molecules/ListItem'

const meta = {
  component: ListItem,
  args: { count: 12, href: '/gb/england/cambridge', label: 'Cambridge' },
  parameters: { frame: 'panel' },
  render: (args) => (
    <List>
      <ListItem {...args} />
    </List>
  ),
} satisfies Meta<typeof ListItem>

export default meta

type Story = StoryObj<typeof meta>

/** Inside a country: a region or area to drill into, with its class count and no glyph. */
export const Default: Story = {}

/** The country list: a flagged country. The icon slot sizes and spaces the flag. */
export const Country: Story = {
  args: { count: 128, flag: 'in', href: '/in', label: 'India' },
}

/** The country list's first row: online classes lead as a placeless entry. */
export const Online: Story = {
  args: {
    className: 'icon:text-[24px] icon:text-contrast-10',
    count: 41,
    description: 'Join from anywhere',
    href: '/online',
    icon: MeditateFigure,
    label: 'Online classes',
  },
}

/** A class in the calendar's lists: its time and town under the name, and a tag for an online one. */
export const Tagged: Story = {
  args: {
    count: undefined,
    description: '7:30 PM · Cambridge',
    href: '/gb/england/cambridge/101',
    label: 'Evening Meditation',
    tag: 'Online',
  },
}

/** The row that ends a region's list, set off by a line: add a class there. */
export const Action: Story = {
  args: {
    action: true,
    count: undefined,
    description: 'Run one, or know of one? Our admins check it before it appears.',
    href: '/world',
    icon: Plus,
    label: 'Add a class in London to the map',
  },
}

/** Given `onClick` instead of `href`, a row is a button in the same chrome: the correction picker. */
export const AsButton: Story = {
  args: {
    className: 'icon:text-primary-11',
    count: undefined,
    href: undefined,
    icon: CalendarClock,
    label: 'The day or time changed',
    onClick: fn(),
  },
}
