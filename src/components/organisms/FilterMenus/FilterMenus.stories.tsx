import type { Meta, StoryObj } from '@storybook/react-vite'
import type { FilterMenusProps } from '@/components/organisms/FilterMenus/FilterMenus'

import { DateTime } from 'luxon'

import { FilterMenus, FilterSideButton, FilterSidePanel } from '@/components/organisms/FilterMenus'
import { StoryAddress } from '@/storybook'

const inAWeek = DateTime.local().plus({ weeks: 1 }).toISODate()
const inAMonth = DateTime.local().plus({ months: 1 }).toISODate()

const LONDON = 'q=London,+UK&center=-0.12,51.5&cc=GB'

// The toolbar's own corner, at an address: every tap writes that address and Clear resets it.
function Row({ path, ...props }: FilterMenusProps & { path: string }) {
  return (
    <StoryAddress path={path}>
      <div className="flex justify-end">
        <FilterMenus {...props} />
      </div>
    </StoryAddress>
  )
}

const meta = {
  component: FilterMenus,
  args: { variant: 'inline' },
  render: (args) => <Row {...args} path="/search?days=2&time=evening" />,
} satisfies Meta<typeof FilterMenus>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/**
 * The inline embed's toolbar, where the row sits at the end beside a list, at the start where the
 * embed stacks, and folds to one Filters button where it would wrap. The boxes stand in for the
 * embed's own width.
 */
export const FittedToToolbar: Story = {
  args: { fit: true },
  render: (args) => (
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
              <FilterMenus {...args} />
            </div>
          </div>
        </StoryAddress>
      ))}
    </div>
  ),
}

/**
 * With `filters=panel`: every question open at once over the inline map's right, with Hide. Folded,
 * one Filters button over the map brings the panel back.
 */
export const SidePanel: Story = {
  argTypes: {
    variant: { control: false },
    fit: { control: false },
    collapse: { control: false },
  },
  render: () => (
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
  ),
}

/** In a country whose classes are all in one language, Class language is left out. */
export const CountryWithOneLanguage: Story = {
  render: (args) => <Row {...args} path="/search?region=ie" />,
}

/** Past two answers a button counts them: When counts days, times, frequency and dates together. */
export const EverythingChosen: Story = {
  render: (args) => (
    <Row
      {...args}
      path={`/search?${LONDON}&format=online&days=1,2,3&time=morning,evening&cadence=WEEKLY&dates=${inAWeek},${inAMonth}&langs=de,en,fr`}
    />
  ),
}

/**
 * Results narrowed to a place, as a place page's filters open them: the place leads the row as a
 * pressed toggle, and pressing it takes the place back. The side panel leads with a Place question
 * that does the same.
 */
export const NarrowedToPlace: Story = {
  render: (args) => (
    <StoryAddress path="/search?region=gb&days=2">
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <FilterMenus {...args} />
        </div>
        <div className="w-[240px]">
          <FilterSidePanel />
        </div>
      </div>
    </StoryAddress>
  ),
}

/** On the calendar the place is its title, so no place toggle leads the row. */
export const OnTheCalendar: Story = {
  render: (args) => <Row {...args} path="/calendar?region=gb" />,
}
