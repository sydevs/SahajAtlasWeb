import type { Meta, StoryObj } from '@storybook/react-vite'

import { Spinner } from '@/components/atoms/Spinner'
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
  component: Spinner,
  args: { color: 'secondary', size: 'md', srLabel: 'Loading' },
} satisfies Meta<typeof Spinner>

export default meta

type Story = StoryObj<typeof meta>

/** A view waiting on its data: the spinner alone, with its "Loading" name for screen readers. */
export const Default: Story = {}

const colors = ['primary', 'secondary', 'current'] as const
const sizes = ['sm', 'md'] as const

export const Matrix: Story = {
  tags: ['!manifest'],
  parameters: MATRIX_SHEET,
  render: () => (
    <VariantGrid>
      <VariantGridHeader>
        <VariantGridHeaderRow>
          <VariantGridHeaderCell />
          {sizes.map((column) => (
            <VariantGridHeaderCell key={column}>{column}</VariantGridHeaderCell>
          ))}
        </VariantGridHeaderRow>
      </VariantGridHeader>
      <VariantGridBody>
        {colors.map((color) => (
          <VariantGridRow key={color}>
            <VariantGridCell isLabel>{color}</VariantGridCell>
            {sizes.map((column) => (
              <VariantGridCell key={column}>
                <Spinner color={color} size={column} />
              </VariantGridCell>
            ))}
          </VariantGridRow>
        ))}
      </VariantGridBody>
    </VariantGrid>
  ),
}
