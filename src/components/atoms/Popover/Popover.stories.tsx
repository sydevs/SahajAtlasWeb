import type { Meta, StoryObj } from '@storybook/react-vite'

import { ChevronDown, MapPin } from 'lucide-react'
import { expect, userEvent, within } from 'storybook/test'

import { Checkbox } from '@/components/atoms/Checkbox'
import { Popover } from '@/components/atoms/Popover'
import { OWN_FRAME_STORY } from '@/storybook'

// A plain styled trigger. The Popover wrapper makes it the focusable `role="button"`, so the
// trigger itself must not be an interactive element: a real <button> inside would give two
// focus stops for one control.
const triggerClass =
  'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-7 px-4 py-2 text-sm font-medium text-foreground pointer-coarse:min-h-11'

const meta = {
  component: Popover,
  args: {
    trigger: (
      <span className={triggerClass}>
        <MapPin size={18} />
        All countries
        <ChevronDown size={16} />
      </span>
    ),
    align: 'end',
    'aria-label': 'Countries',
    children: (
      <div className="flex flex-col gap-2 p-3">
        <Checkbox>India</Checkbox>
        <Checkbox>France</Checkbox>
      </div>
    ),
  },
} satisfies Meta<typeof Popover>

export default meta

type Story = StoryObj<typeof meta>

/** The filter bar's country filter: a trigger that opens a dialog panel of check boxes. */
export const Default: Story = {}

/** The panel open, as a visitor's press leaves it. */
export const Open: Story = {
  parameters: { ...OWN_FRAME_STORY },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)

    await userEvent.click(await body.findByRole('button', { name: /All countries/ }))
    await expect(await body.findByRole('checkbox', { name: 'India' })).toBeVisible()
  },
}
