import type { Meta, StoryObj } from '@storybook/react-vite'

import { List, ListRow } from '@/components/molecules/List'
import { ListItem } from '@/components/molecules/ListItem'

const meta = {
  component: List,
  args: {
    children: [
      <ListItem key="cambridge" count={12} href="/gb/england/cambridge" label="Cambridge" />,
      <ListItem key="oxford" count={7} href="/gb/england/oxford" label="Oxford" />,
      <ListItem key="london" count={3} href="/gb/england/london" label="London" />,
    ],
  },
  // The rows are elements, so the slot has no setting.
  argTypes: { children: { control: false } },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof List>

export default meta

type Story = StoryObj<typeof meta>

/** A region's drawer body: the areas inside it, each a row with its class count. */
export const Default: Story = {}

/**
 * `ListRow` is the shell every row renders its content into: the `li` and its link, the gutter,
 * the hover and press feedback, and the trailing chevron. `ListItem` and `EventListItem` both use
 * it, so the two row kinds cannot drift apart. Build a row of your own on it.
 */
export const Rows: Story = {
  render: () => (
    <List>
      <ListRow className="min-h-14 py-3" href="/world">
        <div className="flex-grow text-lg">Any content</div>
      </ListRow>
      <ListRow className="py-4" href="/world">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="text-lg">A taller row</div>
          <div className="text-sm text-gray-11">Its content stacks; the chevron stays centred.</div>
        </div>
      </ListRow>
    </List>
  ),
}
