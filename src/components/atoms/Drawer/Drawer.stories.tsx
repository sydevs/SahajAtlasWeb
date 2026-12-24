import type { Meta, StoryObj } from '@storybook/react-vite'

import { useState } from 'react'
import { useArgs } from 'storybook/preview-api'

import { Button } from '@/components/atoms/Button'
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
} from '@/components/atoms/Drawer'
import { DrawerClose } from '@/components/atoms/Drawer/Drawer'
import { useIsWideViewport } from '@/config/responsive'

const SNAP_POINTS = ['96px', '300px', 0.97]

const panel = (
  <DrawerContent aria-label="Pune">
    <DrawerHeader>
      <h2 className="text-lg font-semibold">Pune</h2>
    </DrawerHeader>
    <DrawerBody>
      <p className="text-sm text-gray-11">
        A non-modal drawer: the content behind it stays interactive.
      </p>
    </DrawerBody>
    <DrawerFooter>
      <div className="flex justify-end p-3">
        <DrawerClose>
          <Button variant="flat">Close</Button>
        </DrawerClose>
      </div>
    </DrawerFooter>
  </DrawerContent>
)

const meta = {
  component: Drawer,
  args: { children: panel, open: false, dismissible: true },
  argTypes: {
    children: { control: false },
    // The story draws the edge from the viewport, and owns the snap state.
    direction: { control: false },
    snapPoints: { control: false },
    activeSnapPoint: { control: false },
    container: { control: false },
    measureAgainst: { control: false },
  },
  // A place's panel over the map: a fixed left panel on a wide screen and a snap-point bottom
  // sheet on a phone. Resize to see the crossing.
  render: function Render(args) {
    const direction = useIsWideViewport() ? 'left' : 'bottom'
    const isBottom = direction === 'bottom'
    const [{ open }, updateArgs] = useArgs()
    const [snap, setSnap] = useState<number | string | null>(SNAP_POINTS[1])

    return (
      <>
        <Button color="primary" onClick={() => updateArgs({ open: true })}>
          Open drawer
        </Button>
        <Drawer
          {...args}
          activeSnapPoint={isBottom ? snap : undefined}
          direction={direction}
          open={open}
          setActiveSnapPoint={isBottom ? setSnap : undefined}
          snapPoints={isBottom ? SNAP_POINTS : undefined}
          onOpenChange={(next) => updateArgs({ open: next })}
        />
      </>
    )
  },
} satisfies Meta<typeof Drawer>

export default meta

type Story = StoryObj<typeof meta>

/** A place's panel over the map: a left panel on a wide screen, a snap-point bottom sheet on a phone. */
export const Default: Story = {}

/** The drawer already open. */
export const Open: Story = { args: { open: true } }
