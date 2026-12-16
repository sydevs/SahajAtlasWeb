import type { Story, StoryDefault } from '@ladle/react'

import { type ReactNode } from 'react'
import { DateTime } from 'luxon'
import clsx from 'clsx'

import { StoryAddress, StorySection, StoryWrapper } from '../../ladle'

import {
  FilterMenus,
  type FilterMenusProps,
  FilterSideButton,
  FilterSidePanel,
} from './FilterMenus'

export default { title: 'Organisms' } satisfies StoryDefault

const inAWeek = DateTime.local().plus({ weeks: 1 }).toISODate()
const inAMonth = DateTime.local().plus({ months: 1 }).toISODate()

const LONDON = 'q=London,+UK&center=-0.12,51.5&cc=GB'

/** One live row at its own address: every tap writes that address, and Clear resets it. */
function Example({ path, variant }: { path: string; variant?: FilterMenusProps['variant'] }) {
  return (
    <StoryAddress path={path}>
      <Row variant={variant}>
        <FilterMenus variant={variant} />
      </Row>
    </StoryAddress>
  )
}

const Row = ({ variant, children }: { variant?: string; children: ReactNode }) => (
  <div className={clsx('flex justify-end', variant === 'floating' && 'rounded-lg bg-gray-4 p-4')}>
    {children}
  </div>
)

/**
 * FilterMenus — the filters on a computer: Online, pressed to show only online classes, then When
 * and Class language, each opening a small menu with the same questions and live counts as the phone's
 * filters. Where is the place search's question, so no button asks it, except to take back a place
 * the results were narrowed to. They read and write the URL, and every tap applies at once. The row
 * is right-aligned, and Clear (an ×, named "Clear filters") leads it once anything is chosen, so
 * its arrival moves nothing already there.
 *
 * Each row below sits at its own address, so each is live. A set that matches nothing is not the
 * menus' to explain: the list of classes says so, with the way out (`FilterNotice`).
 */
export const Default: Story = () => {
  return (
    <StoryWrapper>
      <StorySection
        description="Inline (the default): smaller bordered buttons in a view's toolbar, as in the full-width calendar. Floating: buttons lifted off the map, in its corner."
        title="Variants"
      >
        <div className="flex flex-col gap-4">
          <Example path="/search?days=2&time=evening" />
          <Example path="/search?days=2&time=evening" variant="floating" />
        </div>
      </StorySection>

      <StorySection
        description="fit, for the inline embed's toolbar: one line where the row fits, one Filters button where it would wrap, opening every question in a modal. At the end beside a list (a box 728px or wider); at the start where the embed stacks, with Clear ending the row rather than leading it. The boxes stand in for the embed's own width."
        title="Fitted to the toolbar"
      >
        <div className="flex flex-col gap-4">
          {[
            { width: 800, label: 'Beside a list' },
            { width: 560, label: 'Stacked' },
            { width: 280, label: 'Too narrow for the row' },
          ].map(({ width, label }) => (
            <StoryAddress key={width} path="/search?format=online&days=2&time=evening">
              <div className="@container max-w-full" style={{ width }}>
                <p className="mb-1 text-xs text-gray-11">
                  {label} · {width}px
                </p>
                <div className="flex rounded-lg border border-dashed border-divider p-2">
                  <FilterMenus fit />
                </div>
              </div>
            </StoryAddress>
          ))}
        </div>
      </StorySection>

      <StorySection
        description="filters=panel: every question open at once over the inline map's right, with Hide. Each tap applies at once, so the foot only clears. Folded, one Filters button over the map brings the panel back."
        title="The side panel"
      >
        <StoryAddress path="/search?days=2&time=evening">
          <div className="flex flex-wrap items-start gap-6">
            <div className="w-[240px]">
              <FilterSidePanel onHide={() => {}} />
            </div>
            <div className="rounded-lg bg-gray-4 p-4">
              <FilterSideButton onShow={() => {}} />
            </div>
          </div>
        </StoryAddress>
      </StorySection>

      <StorySection
        description="Each button names its question. Online, pressed to show only online classes, shows only where the place mixes the two."
        title="Nothing chosen"
      >
        <div className="flex flex-col gap-4">
          <Example path="/search" />
          <Example path="/gb" />
        </div>
      </StorySection>

      <StorySection
        description="Where every class is held in one language, Class language is left out. One chosen before arriving keeps it, so it can be undone."
        title="A country with one language"
      >
        <div className="flex flex-col gap-4">
          <Example path="/search?region=ie" />
          <Example path="/search?region=ie&langs=fr" />
        </div>
      </StorySection>

      <StorySection
        description="An answered button fills and names its answer; Online fills while pressed."
        title="One answer each"
      >
        <Example path={`/search?${LONDON}&format=online&days=2&time=evening&langs=en`} />
      </StorySection>

      <StorySection
        description="Past two answers a button counts them: When counts days, times of day, frequency and dates together."
        title="Everything chosen"
      >
        <Example
          path={`/search?${LONDON}&format=online&days=1,2,3&time=morning,evening&cadence=WEEKLY&dates=${inAWeek},${inAMonth}&langs=de,en,fr`}
        />
      </StorySection>

      <StorySection
        description="Results narrowed to a place, as a place page's filters open them: the place leads the row as a pressed toggle, as Online does, and pressing it takes the place back, leaving it offered until the visitor leaves the results or searches another place. Clear takes it too, unlike a place page's own place. The side panel leads with a Place question that does the same and lingers the same way."
        title="Results narrowed to a place"
      >
        <div className="flex flex-col gap-4">
          <Example path="/search?region=gb&days=2" />
          <StoryAddress path="/search?region=gb&days=2">
            <div className="flex flex-wrap items-start gap-6">
              <div className="w-[240px]">
                <FilterSidePanel />
              </div>
              <div className="rounded-lg bg-gray-4 p-4">
                <FilterSideButton onShow={() => {}} />
              </div>
            </div>
          </StoryAddress>
        </div>
      </StorySection>

      <StorySection
        description="The calendar's buttons are the same, over its own place, which is its title rather than a button."
        title="On the calendar"
      >
        <Example path="/calendar?region=gb" />
      </StorySection>

      <div />
    </StoryWrapper>
  )
}

Default.storyName = 'Filter Menus'
