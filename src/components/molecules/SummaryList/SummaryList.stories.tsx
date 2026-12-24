import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@/components/atoms/Button'
import { SummaryList } from '@/components/molecules/SummaryList'

const edit = (label: string) => (
  <Button aria-label={`Edit: ${label}`} color="primary" size="sm" variant="ghost">
    Edit
  </Button>
)

const listing = [
  {
    id: 'name',
    label: 'Class name',
    value: 'Evening Meditation at Balham Library',
    action: edit('Class name'),
  },
  {
    id: 'when',
    label: 'When',
    value: 'Every Thursday · 7:00 – 8:30 PM',
    action: edit('When'),
  },
  {
    id: 'where',
    label: 'Where',
    value: 'Balham Library, 16 Ramsden Rd, London · Upstairs hall',
    action: edit('Where'),
  },
  {
    id: 'website',
    label: 'Website',
    value: 'Not added',
    muted: true,
    action: (
      <Button color="primary" size="sm" variant="ghost">
        Add
      </Button>
    ),
  },
]

const changes = [
  {
    id: 'when',
    label: 'When',
    previous: 'Every Wednesday · 7:30 – 8:45 PM',
    value: 'Every Thursday · 7:30 – 8:45 PM',
    action: (
      <Button color="primary" size="sm" variant="ghost">
        Undo
      </Button>
    ),
  },
]

const meta = {
  component: SummaryList,
  args: { rows: listing, className: 'w-[352px]' },
} satisfies Meta<typeof SummaryList>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The add-a-class flow's Check step: a new listing read back before it is sent, with Edit on each
 * line, and an optional part left empty as a muted "Not added" with Add.
 */
export const Default: Story = {}

/**
 * A correction's Check step: each changed line as Was and Now, with Undo at its end. It needs
 * `changeLabels` and a `previous` on the row.
 */
export const Changes: Story = {
  args: { rows: changes, changeLabels: { previous: 'Was', current: 'Now' } },
}
