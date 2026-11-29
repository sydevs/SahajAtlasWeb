import type { Story, StoryDefault } from '@ladle/react'
import type { LocatePhase } from '@/lib/locate-machine'

import { type ReactNode, useEffect } from 'react'

import { StorySection, StoryWrapper } from '../../ladle'

import { MapControls } from './MapControls'

import { FilterMenus } from '@/components/organisms/FilterMenus'
import { useFindMe } from '@/components/organisms/Mapbox/find-me'
import { LocatorProvider, useLocator } from '@/hooks/use-locator'

export default { title: 'Organisms' } satisfies StoryDefault

/** A stand-in for the map behind the floating look. */
const MapBackdrop = ({ children }: { children: ReactNode }) => (
  <div className="flex h-56 justify-end rounded-lg bg-gray-4 p-4">{children}</div>
)

const FIX = { coords: { latitude: 50.088, longitude: 14.42 } } as GeolocationPosition

/** Plays one phase of the shared request, through a source of this story's own. */
function PlayPhase({ phase }: { phase: LocatePhase }) {
  const locator = useLocator()

  useEffect(() => {
    useFindMe.setState({ locate: () => {} })

    if (phase !== 'idle') {
      locator.setSource(({ resolve, reject }) => {
        if (phase === 'found') resolve(FIX)
        if (phase === 'failed') reject()
      })
      locator.request().catch(() => {})
    }

    return () => useFindMe.setState({ locate: null })
  }, [locator, phase])

  return null
}

/**
 * MapControls — the map's controls: the filter buttons where they show, "Find my location" where
 * they do not (their Where menu's Near me asks the same question), and the settings menu.
 *
 * **Floating** sits in the full map's top-right corner, over the credits (`MapCorner`); its
 * filter buttons show only while the panel sits beside a map (`useFilterButtonsShown`), which a
 * story alone has none of, so the Interactive story shows them. **Inline** is the toolbar above
 * the inline embed's map.
 *
 * Find-me calls the map's request as `find-me.ts` publishes it, and draws the phase the locator
 * shares with the filters' Near me; the Find me control here plays each phase. With no map, it
 * does not render.
 */
export const Default: Story<{ findMe: LocatePhase }> = ({ findMe }) => {
  return (
    // Keyed, so each phase plays on a locator of its own rather than one a previous pick settled.
    <StoryWrapper key={findMe}>
      <LocatorProvider>
        <PlayPhase phase={findMe} />
        <StorySection
          description="In the full map's corner: find-me and settings in a column, each naming itself on hover."
          title="Floating"
        >
          <MapBackdrop>
            <MapControls />
          </MapBackdrop>
        </StorySection>

        <StorySection
          description="The toolbar above the inline embed's map: the filter buttons, then settings."
          title="Inline"
        >
          <MapControls filterMenus={<FilterMenus />} variant="inline" />
        </StorySection>

        <StorySection
          description="Over the filters' own view, which asks the same questions, find-me stands in for the buttons."
          title="Inline, without the filter buttons"
        >
          <MapControls variant="inline" />
        </StorySection>

        <div />
      </LocatorProvider>
    </StoryWrapper>
  )
}

Default.storyName = 'Map Controls'
Default.args = { findMe: 'idle' }
Default.argTypes = {
  findMe: {
    name: 'Find me',
    options: ['idle', 'locating', 'found', 'failed'],
    control: { type: 'radio' },
    defaultValue: 'idle',
  },
}
