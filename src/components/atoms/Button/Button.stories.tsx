import type { Meta, StoryObj } from '@storybook/react-vite'

import { Expand, Funnel, X } from 'lucide-react'
import { userEvent, within } from 'storybook/test'

import { Button } from '@/components/atoms/Button'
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
  component: Button,
  args: { children: 'Register' },
} satisfies Meta<typeof Button>

export default meta

type Story = StoryObj<typeof meta>

/** A screen's one main action. */
export const Default: Story = {}

/** A drawer header's Close: the glyph alone, subtle until hovered. Its label is its name. */
export const IconOnly: Story = {
  args: { children: 'Close', icon: X, iconOnly: true, size: 'sm', variant: 'ghost' },
}

/** The hint a mouse hover or a keyboard focus opens on a glyph-only button, never a touch tap. */
export const Hint: Story = {
  args: { children: 'Close map', icon: X, iconOnly: true, radius: 'full', variant: 'floating' },
  decorators: [
    (Story) => (
      <div className="py-12">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole('button', { name: 'Close map' }))
    await within(canvasElement.ownerDocument.body).findByRole('tooltip')
  },
}

/** While a form sends: the label stays, so the button keeps its width, and it takes no press. */
export const Loading: Story = { args: { loading: true } }

/** Text that acts, in a line of copy or under a message: "Clear filters". */
export const AsLink: Story = {
  args: { variant: 'link', color: 'primary', children: 'Clear filters' },
}

/**
 * Over the map or the page, where a flat surface would be lost against what moves behind it.
 * The app's two: Expand map and Close map.
 */
export const Floating: Story = {
  args: { variant: 'floating', radius: 'full', size: 'sm' },
  render: (args) => (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-linear-to-br from-primary-5 to-secondary-5 p-6">
      <Button {...args} icon={Expand}>
        Expand map
      </Button>
      <Button {...args} icon={X}>
        Close map
      </Button>
    </div>
  ),
}

const colors = ['primary', 'secondary', 'contrast', 'neutral'] as const
const variants = ['solid', 'flat', 'bordered', 'ghost', 'floating', 'link'] as const
// A glyph alone is no link: the circles leave that one out.
const iconVariants = variants.filter((variant) => variant !== 'link')

/** Every colour in every style, as text and as a glyph. */
export const Matrix: Story = {
  tags: ['!manifest'],
  parameters: MATRIX_SHEET,
  render: () => (
    <div className="flex flex-col gap-8">
      <VariantGrid>
        <VariantGridHeader>
          <VariantGridHeaderRow>
            <VariantGridHeaderCell />
            {variants.map((variant) => (
              <VariantGridHeaderCell key={variant}>{variant}</VariantGridHeaderCell>
            ))}
          </VariantGridHeaderRow>
        </VariantGridHeader>
        <VariantGridBody>
          {colors.map((color) => (
            <VariantGridRow key={color}>
              <VariantGridCell isLabel>{color}</VariantGridCell>
              {variants.map((variant) => (
                <VariantGridCell key={variant}>
                  <Button color={color} variant={variant}>
                    Button
                  </Button>
                </VariantGridCell>
              ))}
            </VariantGridRow>
          ))}
        </VariantGridBody>
      </VariantGrid>

      <VariantGrid>
        <VariantGridHeader>
          <VariantGridHeaderRow>
            <VariantGridHeaderCell />
            {iconVariants.map((variant) => (
              <VariantGridHeaderCell key={variant}>{variant}</VariantGridHeaderCell>
            ))}
          </VariantGridHeaderRow>
        </VariantGridHeader>
        <VariantGridBody>
          {colors.map((color) => (
            <VariantGridRow key={color}>
              <VariantGridCell isLabel>{color}</VariantGridCell>
              {iconVariants.map((variant) => (
                <VariantGridCell key={variant}>
                  <Button
                    iconOnly
                    color={color}
                    icon={Funnel}
                    radius="full"
                    variant={variant}
                  >{`${color} ${variant}`}</Button>
                </VariantGridCell>
              ))}
            </VariantGridRow>
          ))}
        </VariantGridBody>
      </VariantGrid>
    </div>
  ),
}
