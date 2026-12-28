import type { Meta, StoryObj } from '@storybook/react-vite'

import { Globe } from 'lucide-react'

import { Link } from '@/components/atoms/Link'

const meta = {
  component: Link,
  args: { href: '/gb/england/cambridge', children: 'Cambridge' },
} satisfies Meta<typeof Link>

export default meta

type Story = StoryObj<typeof meta>

/** A place in a line of copy: it takes the text around it, and routes inside the widget. */
export const Default: Story = {}

/** A class's booking page: it opens in a new tab, with a safe `rel`, and says so with the arrow. */
export const External: Story = {
  args: { href: 'https://example.com', external: true, children: 'Book on the class website' },
}

/** A call to action that navigates, drawn as a Button: a class's Website tile. */
export const AsButton: Story = {
  args: {
    href: 'https://example.com',
    external: true,
    variant: 'flat',
    icon: Globe,
    children: 'Website',
  },
}
