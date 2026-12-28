import type { Meta, StoryObj } from '@storybook/react-vite'

import { useState } from 'react'

import { PinMap, type PinMapProps } from '@/components/organisms/Mapbox/PinMap'
import { NeedsToken } from '@/storybook'

const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

// Where Geocoding puts Croydon Town Hall: on its street, some 75m from the hall.
const KATHARINE_STREET = { latitude: 51.372367, longitude: -0.100102 }

// The map follows the point its owner holds, so this holds it, and reads it back under the map.
function Placed({ point: initial }: PinMapProps) {
  const [point, setPoint] = useState(initial)

  return hasToken ? (
    <div className="flex flex-col gap-2">
      <PinMap point={point} onMove={setPoint} />
      <p className="text-sm text-gray-11">
        {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
      </p>
    </div>
  ) : (
    <NeedsToken what="venue pin" />
  )
}

const meta = {
  component: PinMap,
  // The map fills its container: the add-a-class panel, under the picked address.
  parameters: { frame: 'panel' },
  args: { point: KATHARINE_STREET, onMove: () => {} },
  render: (args) => <Placed {...args} />,
} satisfies Meta<typeof PinMap>

export default meta

type Story = StoryObj<typeof meta>

/** Drag the pin, or focus it and press the arrow keys: the point under the map follows. */
export const Default: Story = {}
