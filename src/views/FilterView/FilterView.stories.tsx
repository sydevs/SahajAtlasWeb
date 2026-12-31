import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { ViewArgs } from '@/views/story-harness'

import { useMemo } from 'react'
import { DateTime } from 'luxon'

import { SeedSearchParams } from '@/storybook'
import { VIEW_META, ViewHarness } from '@/views/story-harness'
import { FilterView } from '@/views/FilterView/FilterView'
import { geojsonQuery } from '@/config/api'
import { useServedLocale } from '@/hooks/use-served-locale'
import { mockEventSlim } from '@/mocks/events'
import { mockGeojson } from '@/mocks/regions'

// No fallback stories, deliberately. Every read here is non-suspense (`useQuery` for the feed,
// `useRegionMatcher` over the cached region tree), so this view cannot reach an error boundary,
// and a failed feed just leaves the button without its count. A suspense read added to the view
// needs a Loading story here and its failures (#89).
const meta = { component: FilterView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// The feed plus an online class at 2 AM, so the filters offer Night.
const withNightClass = () => {
  const start = DateTime.local().plus({ days: 1 }).set({ hour: 2, minute: 0, second: 0 })

  return {
    ...mockGeojson,
    features: [
      ...mockGeojson.features,
      {
        type: 'Feature' as const,
        id: 199,
        geometry: null,
        properties: {
          id: 199,
          eventType: 'online' as const,
          languages: ['en'],
          region: mockEventSlim.region,
          schedule: { ...mockEventSlim.schedule!, upcomingDates: [start.toJSDate()] },
          webPath: '/united-kingdom/199',
        },
      },
    ],
  }
}

function FilterCase({
  search,
  path,
  night,
  surface,
}: ViewArgs & { search: string; path: string; night: boolean }) {
  const locale = useServedLocale()
  // Stable per case, so `SeedSearchParams` seeds once rather than on every render.
  const params = useMemo(() => new URLSearchParams(search), [search])

  return (
    <ViewHarness
      path={path}
      seed={(client: QueryClient) => {
        if (night) client.setQueryData(geojsonQuery(locale).queryKey, withNightClass())
      }}
      seedKey={`filter-${search}-${path}-${night}`}
      surface={surface}
    >
      <SeedSearchParams params={params}>
        <FilterView />
      </SeedSearchParams>
    </ViewHarness>
  )
}

// Each case is the URL the filters read: every tap writes it, so a case is its query string.
const filterCase = (search: string, { path = '/filters', night = false } = {}): Story => ({
  render: ({ surface }) => (
    <FilterCase night={night} path={path} search={search} surface={surface} />
  ),
})

/** Every question unanswered, with the count of all classes on the button that closes the panel. */
export const NothingPicked = filterCase('')

/** One answer chosen: the count drops to match and Clear filters appears. */
export const APick = filterCase('format=online')

/** Nothing matches: it says so and offers the one removal that brings the most classes back. */
export const NoMatch = filterCase('days=1&time=evening')

/** Nothing matches and no single removal helps, so Clear filters is the way out. */
export const NoSingleWayOut = filterCase('format=offline&days=1&time=evening')

/** The feed holds an online class at 2 AM, so the filters offer Night. */
export const NightClasses = filterCase('', { night: true })

/** Over a place page, it counts that place's classes and never asks about the place itself. */
export const OverAPlacePage = filterCase('days=2', { path: '/gb/filters' })
