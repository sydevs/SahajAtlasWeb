import type { Meta, StoryObj } from '@storybook/react-vite'
import type { MapSearchProps } from '@/components/organisms/Mapbox/MapSearch'
import type { SearchArea } from '@/types'

import { useState } from 'react'
import { MapProvider } from 'react-map-gl/mapbox'

import { MapSearch } from '@/components/organisms/Mapbox'
import { NeedsToken } from '@/storybook'

// The Mapbox geocoder: it needs VITE_MAPBOX_ACCESSTOKEN. Without one the example says so.
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

// Toscana's stored box, which reaches past the region to villages near Bologna.
const TOSCANA: SearchArea = { name: 'Toscana', bounds: [9.686, 42.237, 12.372, 44.473] }

// The field is only itself once it can be typed in, so this holds its text as its owner would.
function Field(props: MapSearchProps) {
  const [text, setText] = useState(props.value)

  return hasToken ? (
    <MapProvider>
      <div className="max-w-md pb-[360px]">
        <MapSearch {...props} value={text} onChange={setText} />
      </div>
    </MapProvider>
  ) : (
    <NeedsToken what="geocoder" />
  )
}

const meta = {
  component: MapSearch,
  args: { value: '', onChange: () => {}, onSelect: () => {} },
  argTypes: { whenEmpty: { control: false } },
  render: (args) => <Field {...args} />,
} satisfies Meta<typeof MapSearch>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/**
 * On a place's page: a few rows from the place, then the world's under a band naming it. Try
 * Venezia, Milano and Firenze.
 */
export const SearchInAPlace: Story = {
  args: { within: TOSCANA },
}
