import type { Meta, StoryObj } from '@storybook/react-vite'

import { Video } from 'lucide-react'
import { fn } from 'storybook/test'

import { Chip } from '@/components/atoms/Chip'
import {
  MATRIX_SHEET,
  VariantGrid,
  VariantGridBody,
  VariantGridCell,
  VariantGridHeader,
  VariantGridHeaderCell,
  VariantGridHeaderRow,
  VariantGridRow,
} from '@/storybook'

const meta = {
  component: Chip,
  args: {
    children: 'Weekly',
    color: 'primary',
    variant: 'flat',
    size: 'sm',
    casing: 'upper',
  },
  argTypes: { icon: { control: false }, closeLabel: { control: 'text' } },
} satisfies Meta<typeof Chip>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** A filter the visitor chose, with its own way to drop it. */
export const Dismissible: Story = {
  args: {
    children: 'Online',
    color: 'neutral',
    closeLabel: 'Remove filter',
    onClose: fn(),
  },
}

/** The "Online" mark on a class: an icon, and the label's own casing. */
export const WithIcon: Story = {
  args: { children: 'Online', color: 'neutral', casing: 'none', icon: <Video size={14} /> },
}

/** The chips under a class's title: its kind, its language, then "Today" when it meets today. */
export const EventChips: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="flex flex-wrap items-center gap-1">
      <Chip color="primary">Weekly</Chip>
      <Chip color="secondary">Français</Chip>
      <Chip color="contrast">Today</Chip>
    </div>
  ),
}

const colors = ['primary', 'secondary', 'contrast', 'neutral'] as const
const variants = ['flat', 'subtle', 'ghost'] as const

export const Matrix: Story = {
  tags: ['!manifest'],
  parameters: MATRIX_SHEET,
  render: () => (
    <VariantGrid>
      <VariantGridHeader>
        <VariantGridHeaderRow>
          <VariantGridHeaderCell />
          {variants.map((column) => (
            <VariantGridHeaderCell key={column}>{column}</VariantGridHeaderCell>
          ))}
        </VariantGridHeaderRow>
      </VariantGridHeader>
      <VariantGridBody>
        {colors.map((color) => (
          <VariantGridRow key={color}>
            <VariantGridCell isLabel>{color}</VariantGridCell>
            {variants.map((column) => (
              <VariantGridCell key={column}>
                <Chip color={color} variant={column}>
                  online
                </Chip>
              </VariantGridCell>
            ))}
          </VariantGridRow>
        ))}
      </VariantGridBody>
    </VariantGrid>
  ),
}
