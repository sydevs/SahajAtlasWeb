import type { Meta, StoryObj } from '@storybook/react-vite'

import { type ReactNode, useState } from 'react'

import { Button } from '@/components/atoms/Button'
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
} from '@/components/atoms/Drawer'
import { DrawerClose, type DrawerProps } from '@/components/atoms/Drawer/Drawer'
import { OWN_FRAME_STORY } from '@/storybook'

const SNAP_POINTS = ['96px', '300px', 0.97]

// What a view puts in a drawer: a title band, a body with the app's gutters, and a footer bar.
function Place({ children }: { children?: ReactNode }) {
  return (
    <DrawerContent aria-label="Pune">
      <DrawerHeader>
        <div className="min-w-0">
          <h2 className="text-xl">Pune</h2>
          <div className="truncate text-sm text-gray-11">Maharashtra, India</div>
        </div>
      </DrawerHeader>
      <DrawerBody className="px-gutter py-4">
        {children ?? (
          <p className="text-sm text-gray-11">
            A non-modal drawer: the map and the content behind it stay interactive.
          </p>
        )}
      </DrawerBody>
      <DrawerFooter className="border-t border-divider px-gutter py-3">
        <DrawerClose>
          <Button variant="flat">Done</Button>
        </DrawerClose>
      </DrawerFooter>
    </DrawerContent>
  )
}

// A drawer is open while it is mounted, so the story mounts it, and a dismissal unmounts it.
function Harness(args: DrawerProps) {
  const [open, setOpen] = useState(true)

  return (
    <>
      <Button color="primary" onClick={() => setOpen(true)}>
        Open drawer
      </Button>
      {open && <Drawer {...args} onClose={() => setOpen(false)} />}
    </>
  )
}

const meta = {
  component: Drawer,
  parameters: { docs: { story: { ...OWN_FRAME_STORY.docs.story, height: '720px' } } },
  args: {
    children: <Place />,
    direction: 'left',
  },
  render: (args) => <Harness {...args} />,
} satisfies Meta<typeof Drawer>

export default meta

type Story = StoryObj<typeof meta>

/** A place's panel over the map on a wide screen: the fixed left panel, closed by swipe, Esc or a click outside. */
export const Default: Story = {}

/** The phone sheet: it rests at a peek, a middle stop or nearly full, and is dragged between them. */
export const BottomSheet: Story = {
  args: { direction: 'bottom' },
  render: function Render(args) {
    const [snap, setSnap] = useState<number | string | null>(SNAP_POINTS[1])

    return (
      <Harness
        {...args}
        activeSnapPoint={snap}
        setActiveSnapPoint={setSnap}
        snapPoints={SNAP_POINTS}
      />
    )
  },
}

/** The calendar's Month: the panel fills the whole frame, minus the floating margins. */
export const Fill: Story = { args: { fill: true } }

/** The filters over the calendar: a modal panel on the right, dragged only by its handle. */
export const FilterPanel: Story = { args: { direction: 'right', modal: true } }
