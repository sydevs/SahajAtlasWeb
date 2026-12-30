import type { Meta, StoryObj } from '@storybook/react-vite'

import { fn } from 'storybook/test'

import { SummaryList } from '@/components/molecules/SummaryList'

const meta = {
  component: SummaryList,
  args: {
    rows: [
      {
        id: 'name',
        label: 'Class name',
        value: 'Evening Meditation at Balham Library',
        action: { word: 'Edit', onClick: fn() },
      },
      {
        id: 'when',
        label: 'When',
        value: 'Every Thursday · 7:00 – 8:30 PM',
        action: { word: 'Edit', onClick: fn() },
      },
      {
        id: 'where',
        label: 'Where',
        value: 'Balham Library, 16 Ramsden Rd, London · Upstairs hall',
        action: { word: 'Edit', onClick: fn() },
      },
      {
        id: 'website',
        label: 'Website',
        value: 'Not added',
        muted: true,
        action: { word: 'Add', onClick: fn() },
      },
    ],
  },
  parameters: { frame: 'panel' },
} satisfies Meta<typeof SummaryList>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The add-a-class flow's Check step: a new listing read back before it is sent, with Edit on each
 * line, and an optional part left empty as a muted "Not added" with Add.
 */
export const Default: Story = {}

/**
 * A correction's Check step: each changed line as Was and Now, with Undo at its end. A row with a
 * `previous` is drawn this way.
 */
export const Changes: Story = {
  args: {
    rows: [
      {
        id: 'when',
        label: 'When',
        previous: 'Every Wednesday · 7:30 – 8:45 PM',
        value: 'Every Thursday · 7:30 – 8:45 PM',
        action: { word: 'Undo', onClick: fn() },
      },
    ],
  },
}
