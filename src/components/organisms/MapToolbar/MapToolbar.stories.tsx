import type { Story, StoryDefault } from '@ladle/react'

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

/**
 * MapToolbar — the toolbar above the inline embed's map, on the views whose results it filters: a
 * view's own control at its start (a list's Calendar, the calendar's List), then the filter
 * buttons fitted to one line (`FilterMenus fit`, whose own story shows the fitting). Inside a box
 * standing in for the embed's width.
 */
export const Default: Story = () => {
  return (
    <StoryWrapper>
      <StorySection
        description="Beside a list: the Calendar at the start, the filter buttons over the map's right."
        title="Beside a list"
      >
        <div className="@container">
          <MapToolbar leading={<Calendar />} />
        </div>
      </StorySection>

      <StorySection
        description="On a phone, under a map strip as wide as the page: the buttons would wrap, so one Filters button stands in, beside the Calendar at the left edge."
        title="On a phone"
      >
        <div className="@container w-[360px] max-w-full">
          <MapToolbar leading={<Calendar />} />
        </div>
      </StorySection>

      <div />
    </StoryWrapper>
  )
}

Default.storyName = 'Map Toolbar'
