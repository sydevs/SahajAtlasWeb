import type { Story, StoryDefault } from '@ladle/react'

import { type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'

import { StorySection, StoryWrapper } from '../../ladle'

import { MapToolbar } from './MapToolbar'

import { Button } from '@/components/atoms/Button'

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

/**
 * MapToolbar — the map's toolbar: the filter buttons where they show, and the settings menu.
 *
 * **Floating** sits in the full map's top-right corner, over the credits (`MapCorner`); its
 * filter buttons show only while the panel sits beside a map (`useFilterButtonsShown`), which a
 * story alone has none of, so the Interactive story shows them. **Inline** is the toolbar above
 * the inline embed's map.
 */
export const Default: Story = () => {
  return (
    <StoryWrapper>
      <StorySection
        description="In the full map's corner: settings, naming itself on hover."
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
          <MapToolbar filters leading={<Calendar />} variant="inline" />
        </div>
      </StorySection>

      <StorySection
        description="On a phone, over a map strip as wide as the page: the buttons would wrap, so one Filters button stands in, and everything but settings sits at the left edge."
        title="Inline, on a phone"
      >
        <div className="@container w-[360px] max-w-full">
          <MapToolbar filters leading={<Calendar />} variant="inline" />
        </div>
      </StorySection>

      <StorySection
        description="Over the filters' own view, which asks the same questions, and a class's page: settings alone."
        title="Inline, without the filter buttons"
      >
        <div className="@container">
          <MapToolbar variant="inline" />
        </div>
      </StorySection>

      <div />
    </StoryWrapper>
  )
}

Default.storyName = 'Map Toolbar'
