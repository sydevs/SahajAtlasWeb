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
import { BASEMAP_SURFACES } from './markers'

import { useTheme } from '@/hooks/use-theme'

export default { title: 'Organisms' } satisfies StoryDefault

const STATES = ['default', 'selected', 'hovered'] as const

type State = (typeof STATES)[number]

const MARKERS: {
  name: string
  is: string
  marker: Omit<MapMarkerProps, 'state'>
  /** The states a map really draws; the component can draw them all. */
  used: readonly State[]
}[] = [
  { name: 'Pin', is: 'One class, at its venue', marker: { shape: 'pin' }, used: STATES },
  {
    name: 'Movable pin',
    is: 'The venue being placed, in Pin Map',
    marker: { shape: 'pin', icon: 'move', size: 1.2 },
    used: ['selected'],
  },
  {
    name: 'Cluster',
    is: 'Several classes, counted',
    marker: { shape: 'bubble', count: 12 },
    used: ['default'],
  },
  {
    name: 'Area marker: online',
    is: "A place's online classes",
    marker: { shape: 'bubble', icon: 'online' },
    used: STATES,
  },
  {
    name: 'Area marker: approximate',
    is: 'A class with no exact place',
    marker: { shape: 'bubble', icon: 'approximate' },
    used: STATES,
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
        {MARKERS.map(({ name, is, marker, used }) => (
          <StoryGridRow key={name}>
            <StoryGridCell isLabel>
              <div className="w-48 text-start">
                <div className="text-foreground">{name}</div>
                <div className="font-normal">{is}</div>
              </div>
            </StoryGridCell>
            {STATES.map((state) => (
              <StoryGridCell key={state}>
                <div className="flex w-28 flex-col items-center gap-1">
                  <div
                    className="flex size-20 items-center justify-center rounded-lg"
                    style={{ background: BASEMAP_SURFACES[theme].land }}
                  >
                    <MapMarker {...marker} state={state} />
                  </div>
                  {!used.includes(state) && (
                    <span className="text-xs text-gray-11">Not used on the map</span>
                  )}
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
 * Every marker the maps draw, from one drawing: a pin or a bubble, the icon it carries, and its
 * state. The atlas map registers the same art as images; this component shows it anywhere else.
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
