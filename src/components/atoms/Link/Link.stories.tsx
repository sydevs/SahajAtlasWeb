import type { Meta, StoryObj } from '@storybook/react-vite'

import { Link } from '@/components/atoms/Link'

const meta = {
  component: Link,
  args: { href: '/gb/england/cambridge', children: 'Cambridge', color: 'neutral' },
  argTypes: { children: { control: 'text' } },
} satisfies Meta<typeof Link>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** A class's booking page: it opens in a new tab and says so with the arrow. */
export const External: Story = {
  args: {
    href: 'https://example.com',
    isExternal: true,
    showAnchorIcon: true,
    children: 'Book on the class website',
  },
}

/** A class's contact line: a phone number. */
export const Phone: Story = {
  args: { href: 'tel:+442012345678', children: '+44 20 1234 5678' },
}
