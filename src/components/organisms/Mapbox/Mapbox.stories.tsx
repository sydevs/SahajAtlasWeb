import type { Meta, StoryObj } from '@storybook/react-vite'

import { MapProvider } from 'react-map-gl/mapbox'

import { FilterMenus } from '@/components/organisms/FilterMenus'
import { Mapbox } from '@/components/organisms/Mapbox'
import { NeedsToken } from '@/storybook'

// A thin skin over Mapbox GL: it needs VITE_MAPBOX_ACCESSTOKEN, and the live GeoJSON the app
// fetches. Without a token the example says so.
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

const meta = {
  component: Mapbox,
  args: { addClass: true },
  // Both slots take elements: the render fills `controls` itself.
  argTypes: { controls: { control: false }, action: { control: false } },
  render: (args) =>
    hasToken ? (
      <div className="h-[70vh] w-full">
        <MapProvider>
          <Mapbox controls={<FilterMenus variant="floating" />} {...args} />
        </MapProvider>
      </div>
    ) : (
      <NeedsToken what="live map" />
    ),
} satisfies Meta<typeof Mapbox>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}
