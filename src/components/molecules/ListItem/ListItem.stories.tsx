import type { Meta, StoryObj } from '@storybook/react-vite'

import { CircleFlag } from 'react-circle-flags'
import { CalendarClock, Plus } from 'lucide-react'
import { fn } from 'storybook/test'

import { Chip } from '@/components/atoms/Chip'
import { MeditateFigure } from '@/components/atoms/Icons'
import { List } from '@/components/molecules/List'
import { ListItem } from '@/components/molecules/ListItem'
import { FLAG_CDN_URL } from '@/lib/flag-cdn'

const FLAG_CLASS = 'h-full w-full rounded-full border border-divider bg-divider'

const flag = (countryCode: string) => (
  <CircleFlag cdnUrl={FLAG_CDN_URL} className={FLAG_CLASS} countryCode={countryCode} />
)

const meta = {
  component: ListItem,
  args: { count: 12, href: '/gb/england/cambridge', label: 'Cambridge' },
  // A glyph and a tag are elements, and a link's address changes nothing on screen.
  argTypes: { icon: { control: false }, tag: { control: false }, href: { control: false } },
  render: (args) => (
    <div className="max-w-md">
      <List>
        <ListItem {...args} />
      </List>
    </div>
  ),
} satisfies Meta<typeof ListItem>

export default meta

type Story = StoryObj<typeof meta>

/** Inside a country: a region or area to drill into, with its class count and no glyph. */
export const Default: Story = {}

/** The country list: a flagged country. The icon slot sizes and spaces the glyph. */
export const Country: Story = {
  args: { count: 128, href: '/in', icon: flag('in'), label: 'India' },
}

/** The country list's first row: online classes lead as a placeless entry. */
export const Online: Story = {
  args: {
    count: 41,
    description: 'Join from anywhere',
    href: '/online',
    icon: <MeditateFigure className="text-contrast-10" size={24} />,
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
    tag: <Chip>Online</Chip>,
  },
}

/** The row that ends a region's list, set off by a line: add a class there. */
export const Action: Story = {
  args: {
    action: true,
    count: undefined,
    description: 'Run one, or know of one? Our admins check it before it appears.',
    href: '/world',
    icon: <Plus aria-hidden size={18} />,
    label: 'Add a class in London to the map',
  },
}

/** Given `onClick` instead of `href`, a row is a button in the same chrome: the correction picker. */
export const AsButton: Story = {
  args: {
    count: undefined,
    href: undefined,
    icon: <CalendarClock aria-hidden className="text-primary-11" size={20} />,
    label: 'The day or time changed',
    onClick: fn(),
  },
}
