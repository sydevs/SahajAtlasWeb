import type { Meta, StoryObj } from '@storybook/react-vite'

import { CalendarDays, Globe, MapPin } from 'lucide-react'

import { ChevronForward, Glyph, MeditateFigure } from '@/components/atoms/Icons'
import { ICONS, OUR_ICONS } from '@/storybook/icons'

const meta = {
  component: MeditateFigure,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component: [
          'Every glyph the app draws, passed to an atom as a component (`icon={Check}`). Most are',
          "Lucide's; `atoms/Icons` adds the ones Lucide lacks or that must mirror in a right-to-left",
          'page. A glyph is 1em square and takes the text colour, so its size is the font size and its',
          'colour is the text colour around it.',
          '',
          'Need one that is not here? [Browse all Lucide icons](https://lucide.dev/icons/), then add it',
          'to the gallery in the same change that first uses it.',
        ].join('\n'),
      },
    },
  },
} satisfies Meta<typeof MeditateFigure>

export default meta

type Story = StoryObj<typeof meta>

const Tile = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex w-24 flex-col items-center gap-2 text-center">
    <span className="text-[28px]">{children}</span>
    <span className="text-xs text-gray-11">{label}</span>
  </div>
)

/** Every Lucide glyph the app renders, by the name it imports. */
export const Lucide: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      {ICONS.map(({ name, Icon }) => (
        <Tile key={name} label={name}>
          <Glyph icon={Icon} />
        </Tile>
      ))}
    </div>
  ),
}

/** The glyphs of our own: the meditating figure, the chevrons that mirror in a right-to-left page, and the spinner. */
export const Ours: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      {OUR_ICONS.map(({ label, Icon }) => (
        <Tile key={label} label={label}>
          <Glyph icon={Icon} />
        </Tile>
      ))}
    </div>
  ),
}

// `text-{role}-11` is the readable on-surface step for the brand roles; neutral text is `gray-12`.
const PALETTE = [
  { name: 'primary', className: 'text-primary-11' },
  { name: 'secondary', className: 'text-secondary-11' },
  { name: 'contrast', className: 'text-contrast-11' },
  { name: 'neutral', className: 'text-gray-12' },
] as const

/** A glyph draws in the text colour, so it takes each palette role from the text around it. */
export const Colours: Story = {
  render: () => (
    <div className="flex flex-col gap-3 text-[18px]">
      {PALETTE.map(({ name, className }) => (
        <span key={name} className={`flex items-center gap-2 ${className}`}>
          <Glyph icon={CalendarDays} />
          <Glyph icon={MapPin} />
          <Glyph icon={Globe} />
          <span className="text-sm font-medium">{name}</span>
        </span>
      ))}
    </div>
  ),
}

/** A glyph follows the font size: the same icon at 12, 16, 20 and 24px, set by `text-[…]`. */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-6">
      {['text-[12px]', 'text-[16px]', 'text-[20px]', 'text-[24px]'].map((size) => (
        <div key={size} className="flex flex-col items-center gap-2">
          <span className={size}>
            <Glyph icon={MapPin} />
          </span>
          <span className="text-xs text-gray-11">{size}</span>
        </div>
      ))}
    </div>
  ),
}

/** The directional glyphs under `dir="rtl"`: a chevron that points forward mirrors with the page. */
export const Mirrored: Story = {
  render: () => (
    <div className="flex items-center gap-6 text-[24px]">
      <span className="flex items-center gap-2" dir="ltr">
        <Glyph icon={ChevronForward} />
        <span className="text-sm text-gray-11">dir=&quot;ltr&quot;</span>
      </span>
      <span className="flex items-center gap-2" dir="rtl">
        <Glyph icon={ChevronForward} />
        <span className="text-sm text-gray-11">dir=&quot;rtl&quot;</span>
      </span>
    </div>
  ),
}
