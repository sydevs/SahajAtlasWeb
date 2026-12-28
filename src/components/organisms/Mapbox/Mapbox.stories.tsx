import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'

import { useEffect } from 'react'
import { MapProvider } from 'react-map-gl/mapbox'
import { fn } from 'storybook/test'

import { FilterMenus } from '@/components/organisms/FilterMenus'
import { Mapbox } from '@/components/organisms/Mapbox'
import { useMapController } from '@/hooks/use-map-controller'
import { MapboxControllerProvider } from '@/hooks/use-map-controller-mapbox'
import { LocatorProvider } from '@/hooks/use-locator'
import { NeedsToken } from '@/storybook'

// A thin skin over Mapbox GL: it needs VITE_MAPBOX_ACCESSTOKEN. Without a token the example says
// so. The classes come from the library's fixtures, as every SahajCloud read does.
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

// Eastern England, around the fixture feed's one located class.
const EAST_ANGLIA: [number, number, number, number] = [-0.6, 51.8, 0.9, 52.6]

// The map boots on the whole world and a view frames it, so this stands in for the view.
function Framed({ children }: { children: ReactNode }) {
  const { frameSearch } = useMapController()

  useEffect(() => frameSearch({ bbox: EAST_ANGLIA }), [frameSearch])

  return children
}

const meta = {
  component: Mapbox,
  parameters: { layout: 'fullscreen' },
  render: (args) =>
    hasToken ? (
      // The camera providers the interface mounts the map under, and a box for it to fill.
      <LocatorProvider>
        <MapProvider>
          <MapboxControllerProvider inline>
            <Framed>
              <div className="relative h-[80vh] w-full">
                <Mapbox {...args} />
              </div>
            </Framed>
          </MapboxControllerProvider>
        </MapProvider>
      </LocatorProvider>
    ) : (
      <NeedsToken what="live map" />
    ),
} satisfies Meta<typeof Mapbox>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The full map: drag and zoom it, press a pin to open its class. The filter buttons sit in its
 * corner above the credits, and Add a class at the bottom.
 */
export const Default: Story = {
  args: { controls: <FilterMenus variant="floating" />, addClass: true },
}

/**
 * The inline embed's map: a still picture with no controls on it, where a tap anywhere opens the
 * full map and the page keeps the wheel.
 */
export const StillPicture: Story = {
  args: { onTap: fn(), cooperative: true },
}
