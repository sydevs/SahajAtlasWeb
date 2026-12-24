import type { Meta, StoryObj } from '@storybook/react-vite'
import type { SearchFiltersProps } from '@/components/organisms/SearchFilters/SearchFilters'
import type { Geojson } from '@/types'

import { useMemo, useState } from 'react'

import { SearchFilters } from '@/components/organisms/SearchFilters'
import { mockEventSlimList } from '@/mocks/events'
import { DEFAULT_FILTERS, facetCounts, scopeFacets } from '@/lib/shape'

// A few distinct language sets, so the Language question has options to count.
const LANGUAGE_SETS = [['en'], ['fr'], ['hi', 'en'], ['de']]

const mockGeojson: Geojson = {
  type: 'FeatureCollection',
  features: mockEventSlimList.map((slim, index) => ({
    type: 'Feature',
    geometry: null,
    // The form only reads `languages` off the feed.
    properties: {
      id: slim.id,
      eventType: slim.eventType,
      languages: LANGUAGE_SETS[index % LANGUAGE_SETS.length],
      address: slim.address,
      schedule: slim.schedule,
      region: slim.region,
      webPath: slim.webPath,
    },
  })),
}

const scope = mockGeojson.features.map((feature) => feature.properties)
const { relevance } = scopeFacets(scope)

// The form is fully controlled: this holds the answers it reports, as its owner does.
function Controlled(props: SearchFiltersProps) {
  const [filters, setFilters] = useState(props.value)

  return (
    <div className="max-w-sm">
      <SearchFilters {...props} value={filters} onChange={setFilters} />
    </div>
  )
}

function Counted(props: SearchFiltersProps) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const facets = useMemo(() => ({ counts: facetCounts(scope, filters), relevance }), [filters])

  return (
    <div className="max-w-sm">
      <SearchFilters {...props} facets={facets} value={filters} onChange={setFilters} />
    </div>
  )
}

const meta = {
  component: SearchFilters,
  args: { value: DEFAULT_FILTERS, onChange: () => {} },
  // The panel's own width, as the filter drawer gives it: centred, the form shrinks to its
  // widest label and the seven weekday pills fall under the tap floor.
  parameters: { layout: 'padded' },
  render: (args) => <Controlled {...args} />,
} satisfies Meta<typeof SearchFilters>

export default meta

type Story = StoryObj<typeof meta>

/**
 * Before the feed loads: every question but Class language, with no numbers. Frequency and Dates
 * sit under More filters.
 */
export const Default: Story = {}

/**
 * With the feed: each option shows how many classes it leaves, an option that leaves none is
 * disabled unless selected, and a question that cannot narrow this scope is not asked.
 */
export const WithCounts: Story = {
  argTypes: { facets: { control: false }, value: { control: false } },
  render: (args) => <Counted {...args} />,
}

/** The map's side panel: online or in person in a column, dropdowns, time of day under More filters. */
export const Compact: Story = { args: { compact: true } }

/** Results narrowed to a place lead with its toggle, pressed; pressing it widens the search. */
export const NarrowedToPlace: Story = {
  args: { place: { slug: 'gb', name: 'United Kingdom', pressed: true } },
}
