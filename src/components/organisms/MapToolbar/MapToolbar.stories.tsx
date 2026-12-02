import type { Story, StoryDefault } from '@ladle/react'
import type { LocatePhase } from '@/lib/locate-machine'

import { type ReactNode, useEffect } from 'react'
import { CalendarDays } from 'lucide-react'

import { StorySection, StoryWrapper } from '../../ladle'

import { MapToolbar } from './MapToolbar'

import { Button } from '@/components/atoms/Button'
import { FilterMenus } from '@/components/organisms/FilterMenus'
import { useFindMe } from '@/components/organisms/Mapbox/find-me'
import { LocatorProvider, useLocator } from '@/hooks/use-locator'

export default { title: 'Organisms' } satisfies StoryDefault

/** What a list's view puts at the inline row's start (`CalendarButton`, which needs a drawer). */
const Calendar = () => (
  <Button className="shrink-0" color="primary" size="sm" variant="flat">
    <CalendarDays aria-hidden size={18} />
    Calendar
  </Button>
)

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
 * MapToolbar — the map's toolbar: the filter buttons where they show, "Find my location", and
 * the settings menu.
 *
 * **Floating** sits in the full map's top-right corner, over the credits (`MapCorner`); its
 * filter buttons show only while the panel sits beside a map (`useFilterButtonsShown`), which a
 * story alone has none of, so the Interactive story shows them. **Inline** is the toolbar above
 * the inline embed's map.
 *
 * Find-me calls the map's request as `find-me.ts` publishes it, and draws the phase the locator
 * shares with the place search's "Find my location"; the Find me control here plays each phase.
 * With no map, it does not render.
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
            <MapToolbar />
          </MapBackdrop>
        </StorySection>

        <StorySection
          description="The toolbar above the inline embed's map, beside a list: a list's Calendar at its start, the filter buttons over the map's right, then settings."
          title="Inline"
        >
          <div className="@container">
            <MapToolbar filterMenus={<FilterMenus />} leading={<Calendar />} variant="inline" />
          </div>
        </StorySection>

        <StorySection
          description="On a phone, over a map strip as wide as the page: one Filters button, and everything but settings at the left edge."
          title="Inline, on a phone"
        >
          <div className="@container w-[360px] max-w-full">
            <MapToolbar
              filterMenus={<FilterMenus collapse />}
              leading={<Calendar />}
              variant="inline"
            />
          </div>
        </StorySection>

        <StorySection
          description="Over the filters' own view, which asks the same questions, find-me stands in for the buttons."
          title="Inline, without the filter buttons"
        >
          <div className="@container">
            <MapToolbar variant="inline" />
          </div>
        </StorySection>

        <div />
      </LocatorProvider>
    </StoryWrapper>
  )
}

Default.storyName = 'Map Toolbar'
Default.args = { findMe: 'idle' }
Default.argTypes = {
  findMe: {
    name: 'Find me',
    options: ['idle', 'locating', 'found', 'failed'],
    control: { type: 'radio' },
    defaultValue: 'idle',
  },
}
