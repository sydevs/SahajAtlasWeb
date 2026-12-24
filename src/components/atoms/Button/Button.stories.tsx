import type { Meta, StoryObj } from '@storybook/react-vite'

import { Expand, Funnel, X } from 'lucide-react'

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
  args: { children: 'Register', color: 'primary', variant: 'solid', size: 'md', radius: 'sm' },
} satisfies Meta<typeof Button>

export default meta

type Story = StoryObj<typeof meta>

/** A screen's one main action. */
export const Default: Story = {}

/** A drawer header's Close: a glyph alone, named by its `aria-label`, subtle until hovered. */
export const IconOnly: Story = {
  args: {
    isIconOnly: true,
    size: 'sm',
    variant: 'ghost',
    color: 'neutral',
    'aria-label': 'Close',
    children: <X size={20} />,
  },
  argTypes: { children: { control: false } },
}

/** While a form sends: the label stays, so the button keeps its width, and it takes no press. */
export const Loading: Story = { args: { isLoading: true } }

/** An `href` makes it a real link that looks like a button: a class's external booking page. */
export const AsLink: Story = {
  args: { href: 'https://example.com', variant: 'flat', children: 'Book on the class website' },
}

/**
 * Over the map or the page, where a flat surface would be lost against what moves behind it.
 * The app's two: Expand map and Close map.
 */
export const Floating: Story = {
  args: { variant: 'floating', radius: 'full', size: 'sm', color: 'neutral' },
  render: (args) => (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-linear-to-br from-primary-5 to-secondary-5 p-6">
      <Button {...args}>
        <Expand size={16} />
        Expand map
      </Button>
      <Button {...args}>
        <X size={16} />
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
                    isIconOnly
                    aria-label={`${color} ${variant}`}
                    color={color}
                    radius="full"
                    variant={variant}
                  >
                    <Funnel size={20} />
                  </Button>
                </VariantGridCell>
              ))}
            </VariantGridRow>
          ))}
        </VariantGridBody>
      </VariantGrid>
    </div>
  ),
}
