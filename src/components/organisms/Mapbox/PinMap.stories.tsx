import type { Story, StoryDefault } from '@ladle/react'

import { useState } from 'react'

import { NeedsToken, StorySection, StoryWrapper } from '../../ladle'

import { PinMap } from './PinMap'

export default { title: 'Organisms' } satisfies StoryDefault

const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

// Where Geocoding puts Croydon Town Hall: on its street, some 75m from the hall.
const KATHARINE_STREET = { latitude: 51.372367, longitude: -0.100102 }

const Placed = () => {
  const [point, setPoint] = useState(KATHARINE_STREET)

  return (
    // The add-a-class panel's width, where the map draws under the picked address.
    <div className="flex max-w-[352px] flex-col gap-2">
      <PinMap point={point} onMove={setPoint} />
      <p className="text-sm text-gray-11">
        {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
      </p>
    </div>
  )
}

/**
 * The small map under a picked venue address in the add-a-class flow (#634). It holds the movable
 * pin, which the visitor places on the building; that point is the one submitted.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection
      description="Drag the pin, or focus it and press the arrow keys: the point under the map follows. Near an edge, the arrow keys bring the map along."
      title="Movable pin"
    >
      {hasToken ? <Placed /> : <NeedsToken what="venue pin" />}
    </StorySection>
  </StoryWrapper>
)

Default.storyName = 'Pin Map'
