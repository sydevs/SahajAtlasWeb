import type { Meta, StoryObj } from '@storybook/react-vite'

import { MapMarker, type MapMarkerProps } from '@/components/organisms/Mapbox/MapMarker'
import { BASEMAP_SURFACES, MARKER_HIGHLIGHT } from '@/components/organisms/Mapbox/markers'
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

const STATES = ['default', 'selected', 'hovered'] as const

// Each state as the map draws it: a highlight takes the contrast colour, and a highlighted bubble
// grows from its full size whatever it carries.
const STATE_PROPS: Record<
  MapMarkerProps['shape'],
  Record<(typeof STATES)[number], Partial<MapMarkerProps>>
> = {
  pin: {
    default: {},
    selected: { color: 'contrast' },
    hovered: { color: 'contrast', hovered: true },
  },
  bubble: {
    default: {},
    selected: { color: 'contrast', size: MARKER_HIGHLIGHT.bubble.selected.scale },
    hovered: { color: 'contrast', hovered: true, size: 1 },
  },
}

const MARKERS: { name: string; is: string; marker: MapMarkerProps }[] = [
  { name: 'Pin', is: 'One class, at its venue', marker: { shape: 'pin' } },
  {
    name: 'Movable pin',
    is: 'The venue being placed, in Pin Map',
    marker: { shape: 'pin', icon: 'move', size: 1.2 },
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
                  <MapMarker {...STATE_PROPS[marker.shape][state]} {...marker} />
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
