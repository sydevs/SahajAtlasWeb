import type { Meta, StoryObj } from '@storybook/react-vite'

import { MapMarker, type MapMarkerProps } from '@/components/organisms/Mapbox/MapMarker'
import {
  BASEMAP_SURFACES,
  MARKER_HIGHLIGHT,
  markerScale,
} from '@/components/organisms/Mapbox/markers'
import { useTheme } from '@/hooks/use-theme'
import {
  VariantGrid,
  VariantGridBody,
  VariantGridCell,
  VariantGridHeader,
  VariantGridHeaderCell,
  VariantGridHeaderRow,
  VariantGridRow,
  MATRIX_SHEET,
} from '@/storybook'

const meta = {
  component: MapMarker,
  args: { shape: 'pin', color: 'primary' },
} satisfies Meta<typeof MapMarker>

export default meta

type Story = StoryObj<typeof meta>

/** One class, at its venue. */
export const Default: Story = {}

/** Several classes at one zoom: a bubble counting them. */
export const Cluster: Story = { args: { shape: 'bubble', count: 12 } }

/** A place's online classes, which have no point of their own: a smaller bubble with a glyph. */
export const AreaMarker: Story = { args: { shape: 'bubble', icon: 'monitor' } }

const STATES = ['default', 'selected', 'hovered'] as const

const MARKERS: { name: string; is: string; marker: MapMarkerProps }[] = [
  { name: 'Pin', is: 'One class, at its venue', marker: { shape: 'pin' } },
  {
    name: 'Movable pin',
    is: 'The venue being placed, in Pin Map',
    marker: { shape: 'pin', icon: 'move', scale: 1.2 },
  },
  { name: 'Cluster', is: 'Several classes, counted', marker: { shape: 'bubble', count: 12 } },
  {
    name: 'Area marker: online',
    is: "A place's online classes",
    marker: { shape: 'bubble', icon: 'monitor' },
  },
  {
    name: 'Area marker: approximate',
    is: 'A class with no exact place',
    marker: { shape: 'bubble', icon: 'moon' },
  },
]

// Each state as the map draws it: a highlight takes the contrast colour, and its layer scales and
// fades the art by `MARKER_HIGHLIGHT`. A highlighted bubble grows from its full size, whatever it
// carries, and a pin from its own.
function inState(marker: MapMarkerProps, state: (typeof STATES)[number]) {
  if (state === 'default') return { marker, opacity: 1 }

  const { scale, opacity } = MARKER_HIGHLIGHT[marker.shape][state]
  const base = marker.shape === 'bubble' ? 1 : markerScale(marker)

  return { marker: { ...marker, color: 'contrast' as const, scale: base * scale }, opacity }
}

// On the basemap's own land colour, by the name the code uses. A selected area marker also draws
// its ring on the map.
const Markers = () => {
  const { theme } = useTheme()

  return (
    <VariantGrid>
      <VariantGridHeader>
        <VariantGridHeaderRow>
          <VariantGridHeaderCell />
          {STATES.map((state) => (
            <VariantGridHeaderCell key={state}>
              <span className="capitalize">{state}</span>
            </VariantGridHeaderCell>
          ))}
        </VariantGridHeaderRow>
      </VariantGridHeader>
      <VariantGridBody>
        {MARKERS.map(({ name, is, marker }) => (
          <VariantGridRow key={name}>
            <VariantGridCell isLabel>
              <div className="w-48 text-start">
                <div className="text-foreground">{name}</div>
                <div className="font-normal">{is}</div>
              </div>
            </VariantGridCell>
            {STATES.map((state) => (
              <VariantGridCell key={state}>
                <div
                  className="flex size-20 items-center justify-center rounded-lg"
                  style={{ background: BASEMAP_SURFACES[theme].land }}
                >
                  <span style={{ opacity: inState(marker, state).opacity }}>
                    <MapMarker {...inState(marker, state).marker} />
                  </span>
                </div>
              </VariantGridCell>
            ))}
          </VariantGridRow>
        ))}
      </VariantGridBody>
    </VariantGrid>
  )
}

/** Every shape in every state, on the basemap's land colour. */
export const Matrix: Story = {
  tags: ['!manifest'],
  parameters: MATRIX_SHEET,
  render: () => <Markers />,
}
