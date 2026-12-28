import type { Meta, StoryObj } from '@storybook/react-vite'
import type { IconType } from '@/components/atoms/props'

import { Flag, Info, RotateCw } from 'lucide-react'
import { fn } from 'storybook/test'

import { Alert } from '@/components/atoms/Alert'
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
  component: Alert,
  args: {
    title: 'Registration not sent',
    description: 'We could not send your registration. Try again.',
    icon: Info as IconType | false,
  },
  parameters: { frame: 'panel' },
} satisfies Meta<typeof Alert>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** The registration form's note on an online class: bordered, with no icon. */
export const NoIcon: Story = {
  args: {
    color: 'primary',
    variant: 'bordered',
    icon: false,
    title: 'This class is online',
    description: 'You will get the joining link by email.',
  },
}

/** A notice the visitor can put away. */
export const Dismissible: Story = {
  args: {
    color: 'primary',
    title: undefined,
    description: 'Cambridge classes are shown first.',
    onClose: fn(),
  },
}

/** A failure with its ways out under the message, as a page that could not load offers them. */
export const WithActions: Story = {
  args: {
    color: 'danger',
    title: undefined,
    description: 'Something went wrong on our side.',
    role: 'alert',
    actions: [
      { label: 'Try again', icon: RotateCw, onClick: fn() },
      { label: 'Report an issue', icon: Flag, onClick: fn() },
    ],
  },
}

const colors = ['primary', 'secondary', 'contrast', 'neutral', 'danger'] as const
const variants = ['flat', 'bordered'] as const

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
                <Alert
                  actions={[{ label: 'Try again', icon: RotateCw, onClick: () => {} }]}
                  color={color}
                  description="A short status message."
                  title="Heads up"
                  variant={column}
                />
              </VariantGridCell>
            ))}
          </VariantGridRow>
        ))}
      </VariantGridBody>
    </VariantGrid>
  ),
}
