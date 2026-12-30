import type { Meta, StoryObj } from '@storybook/react-vite'

import { Spinner } from '@/components/atoms/Spinner'
import { MATRIX_SHEET, VariantGrid } from '@/storybook'

const meta = {
  component: Spinner,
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
    <VariantGrid columns={sizes} rows={colors}>
      {(color, size) => <Spinner color={color} size={size} />}
    </VariantGrid>
  ),
}
