import type { Story, StoryDefault } from '@ladle/react'

import {
  StoryGrid,
  StoryGridBody,
  StoryGridCell,
  StoryGridHeader,
  StoryGridHeaderCell,
  StoryGridHeaderRow,
  StoryGridRow,
  StorySection,
  StoryWrapper,
} from '../../ladle'

import { MapMarker, type MapMarkerProps } from './MapMarker'
import { BASEMAP_SURFACES, MARKER_HIGHLIGHT } from './markers'

import { useTheme } from '@/hooks/use-theme'

export default { title: 'Organisms' } satisfies StoryDefault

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

const Markers = () => {
  const { theme } = useTheme()

  return (
    <StoryGrid>
      <StoryGridHeader>
        <StoryGridHeaderRow>
          <StoryGridHeaderCell />
          {STATES.map((state) => (
            <StoryGridHeaderCell key={state} size="secondary">
              <span className="capitalize">{state}</span>
            </StoryGridHeaderCell>
          ))}
        </StoryGridHeaderRow>
      </StoryGridHeader>
      <StoryGridBody>
        {MARKERS.map(({ name, is, marker }) => (
          <StoryGridRow key={name}>
            <StoryGridCell isLabel>
              <div className="w-48 text-start">
                <div className="text-foreground">{name}</div>
                <div className="font-normal">{is}</div>
              </div>
            </StoryGridCell>
            {STATES.map((state) => (
              <StoryGridCell key={state}>
                <div
                  className="flex size-20 items-center justify-center rounded-lg"
                  style={{ background: BASEMAP_SURFACES[theme].land }}
                >
                  <MapMarker {...STATE_PROPS[marker.shape][state]} {...marker} />
                </div>
              </StoryGridCell>
            ))}
          </StoryGridRow>
        ))}
      </StoryGridBody>
    </StoryGrid>
  )
}

/**
 * Every marker the maps draw, from one drawing: a shape, an icon, a brand colour, and whether it is
 * hovered. The atlas map registers the same art as images; this component shows it anywhere else.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection
      description="On the basemap's own land colour, by the name the code uses. A selected area marker also draws its ring on the map."
      title="Markers"
    >
      <Markers />
    </StorySection>
  </StoryWrapper>
)

Default.storyName = 'Map Marker'
