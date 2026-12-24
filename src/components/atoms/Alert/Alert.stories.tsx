import type { Meta, StoryObj } from '@storybook/react-vite'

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
    color: 'danger',
    variant: 'flat',
    size: 'md',
    textAlign: 'left',
    role: 'status',
    description: 'We could not send your registration. Try again.',
  },
  argTypes: {
    title: { control: 'text' },
    description: { control: 'text' },
    closeLabel: { control: 'text' },
    icon: { control: false },
    children: { control: false },
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Alert>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** The registration form's note on an online class: bordered, with no icon. */
export const TitleAndDescription: Story = {
  args: {
    color: 'primary',
    variant: 'bordered',
    icon: false,
    title: 'This class is online',
    description: 'You will get the joining link by email.',
  },
}

/**
 * A long failure message in a narrow form, as the report-an-issue form shows it: `align: 'start'`
 * pins the icon to the first line, where one line of text would centre it.
 */
export const Wrapping: Story = {
  args: {
    align: 'start',
    role: 'alert',
    description:
      'We could not send your report. Check your connection, then try again in a moment.',
  },
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
}

/** A notice the visitor can put away. */
export const Dismissible: Story = {
  args: {
    color: 'primary',
    description: 'Cambridge classes are shown first.',
    closeLabel: 'Dismiss',
    onClose: fn(),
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
