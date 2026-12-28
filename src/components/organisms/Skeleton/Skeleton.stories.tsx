import type { Meta, StoryObj } from '@storybook/react-vite'

import {
  Skeleton,
  SkeletonBlock,
  SkeletonGroup,
  SkeletonLine,
} from '@/components/organisms/Skeleton/Skeleton'
import { SKELETON_SHAPES, type SkeletonView } from '@/components/organisms/Skeleton/shape'
import { MATRIX_SHEET } from '@/storybook'

// A panel's content: the drawer supplies this box around it.
const PANEL =
  'flex h-[560px] w-[384px] flex-col overflow-clip rounded-2xl border border-divider bg-background'

const meta = {
  component: Skeleton,
  render: (args) => (
    <div className={PANEL}>
      <Skeleton {...args} />
    </div>
  ),
} satisfies Meta<typeof Skeleton>

export default meta

type Story = StoryObj<typeof meta>

/** The first screen: its title and the search field, over place rows. */
export const Default: Story = {}

/**
 * A class on the phone sheet, whose header sits closer to its handle. Register pins to the sheet's
 * foot once the class arrives, so the placeholder leaves it out.
 */
export const PhoneSheet: Story = {
  args: { view: 'class', direction: 'bottom' },
}

/** Every view's loading panel, under the name the route gives it. */
export const Matrix: Story = {
  tags: ['!manifest'],
  parameters: MATRIX_SHEET,
  render: () => (
    <div className="flex flex-wrap gap-6">
      {(Object.keys(SKELETON_SHAPES) as SkeletonView[]).map((view) => (
        <div key={view} className="flex flex-col gap-1">
          <code className="text-xs text-gray-11">{view}</code>
          <div className={PANEL}>
            <Skeleton view={view} />
          </div>
        </div>
      ))}
    </div>
  ),
}

const TEXT = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl'] as const

/**
 * The shapes a panel is built from, for a view that draws its own loading state. A line takes the
 * text classes of the line it stands for, so it is exactly that line's height; a block is any
 * other shape, sized by the caller.
 */
export const LinesAndBlocks: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="grid max-w-xl grid-cols-[auto_1fr_1fr] items-start gap-x-6 gap-y-2">
        {TEXT.map((size) => (
          <div key={size} className="contents">
            <code className="text-xs text-gray-11">{size}</code>
            <SkeletonGroup className="border-y border-dashed border-divider">
              <SkeletonLine className={size} width="w-3/4" />
            </SkeletonGroup>
            <div className={`border-y border-dashed border-divider ${size}`}>
              Evening meditation
            </div>
          </div>
        ))}
      </div>
      <SkeletonGroup className="flex max-w-md items-center gap-3">
        <SkeletonBlock className="h-6 w-6 rounded-full" />
        <SkeletonBlock className="h-5 w-24" />
        <SkeletonBlock className="h-10 flex-1" />
      </SkeletonGroup>
    </div>
  ),
}
