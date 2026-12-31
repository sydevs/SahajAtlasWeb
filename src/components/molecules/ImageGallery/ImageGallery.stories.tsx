import type { Meta, StoryObj } from '@storybook/react-vite'
import type { EventImage } from '@/types'

import { expect, userEvent, within } from 'storybook/test'

import { ImageGallery } from '@/components/molecules/ImageGallery'
import { OWN_FRAME_STORY } from '@/storybook'

const images: EventImage[] = [
  {
    url: 'https://picsum.photos/seed/atlas-hall/1600/1200',
    width: 1600,
    height: 1200,
    alt: 'Meditation hall',
  },
  {
    url: 'https://picsum.photos/seed/atlas-group/1200/1600',
    width: 1200,
    height: 1600,
    alt: 'Group session',
  },
  {
    url: 'https://picsum.photos/seed/atlas-garden/1600/900',
    width: 1600,
    height: 900,
    alt: 'Garden venue',
  },
  {
    url: 'https://picsum.photos/seed/atlas-candle/1200/1200',
    width: 1200,
    height: 1200,
    alt: 'Candle',
  },
  {
    url: 'https://picsum.photos/seed/atlas-path/1200/1500',
    width: 1200,
    height: 1500,
    alt: 'Path to the venue',
  },
]

const meta = {
  component: ImageGallery,
  args: { images },
  parameters: { frame: 'panel' },
} satisfies Meta<typeof ImageGallery>

export default meta

type Story = StoryObj<typeof meta>

/** A class's photos, two to a row, each at its own proportions. */
export const Default: Story = {}

/** A class with one photo: it spans the full width. */
export const OnePicture: Story = { args: { images: [images[0]] } }

/** A tap opens a picture full screen, where the arrows or a swipe step through the rest. */
export const Lightbox: Story = {
  parameters: OWN_FRAME_STORY,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await canvas.findByRole('button', { name: 'Garden venue' }))
    await expect(await body.findByRole('dialog')).toBeVisible()
  },
}
