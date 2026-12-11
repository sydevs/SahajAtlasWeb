// @vitest-environment jsdom
import type { EventSchedule, GeoFeature } from '@/types'
import type { PickedPlace } from '@/lib/event-submission'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { DateTime } from 'luxon'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { usePossibleDuplicates } from './use-possible-duplicates'

import { geojsonQuery } from '@/config/api'
import { mockGeojson } from '@/mocks/regions'

// Whether the candidates follow the feed into the cache is a re-render, which only a mounted
// observer shows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const ZONE = 'Europe/London'

// Ahead of whenever this runs: a listed class with no session left is not a possible duplicate,
// so a fixed date would stop being one the day it passed.
const WEDNESDAY = (() => {
  const now = DateTime.now().setZone(ZONE)
  const wednesday = now.startOf('week').plus({ days: 2 }).set({ hour: 18 })

  return (wednesday > now ? wednesday : wednesday.plus({ weeks: 1 })).toJSDate()
})()

const schedule: EventSchedule = {
  firstDate: WEDNESDAY,
  firstDate_tz: ZONE,
  endTime: '19:30',
  recurrenceType: 'WEEKLY',
  interval: 1,
  weekdays: ['WE'],
  upcomingDates: [WEDNESDAY],
}

const place: PickedPlace = {
  label: '12 Heath Street, London',
  latitude: 51.5561,
  longitude: -0.1786,
  location: {},
}

const listed: GeoFeature = {
  type: 'Feature',
  id: 404,
  geometry: { type: 'Point', coordinates: [place.longitude!, place.latitude!] },
  properties: {
    id: 404,
    title: 'Wednesday evening',
    eventType: 'offline',
    languages: ['en'],
    schedule,
    region: mockGeojson.features[0].properties.region,
    webPath: '/gb/london/404',
  },
}

let found: ReturnType<typeof usePossibleDuplicates> | undefined

function Probe() {
  found = usePossibleDuplicates(place, schedule)

  return null
}

/** Mounts the probe, then lets whatever the test seeded reach its observers. */
async function mounted(seed: (client: QueryClient) => void) {
  const client = new QueryClient()
  const root = createRoot(document.createElement('div'))

  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  )
  await act(async () => {
    seed(client)
    // React Query notifies its observers on a timeout, not a microtask.
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  return { client, root }
}

describe('usePossibleDuplicates', () => {
  it('names a listed class once the feed lands, without fetching anything itself', async () => {
    const { client, root } = await mounted((seeded) => {
      seeded.setQueryData(geojsonQuery('en').queryKey, { ...mockGeojson, features: [listed] })
    })

    expect(client.isFetching()).toBe(0)
    expect(found).toEqual([
      { id: 404, title: 'Wednesday evening', path: '/gb/london/404', event: listed.properties },
    ])

    act(() => root.unmount())
  })

  it('still names one the feed gave no title, for the view to name by its place', async () => {
    const untitled = { ...listed, properties: { ...listed.properties, title: null } }
    const { root } = await mounted((seeded) =>
      seeded.setQueryData(geojsonQuery('en').queryKey, { ...mockGeojson, features: [untitled] }),
    )

    expect(found).toMatchObject([{ id: 404, title: '' }])

    act(() => root.unmount())
  })

  it('finds nothing while the feed has not been loaded', async () => {
    const { client, root } = await mounted(() => {})

    expect(found).toEqual([])
    expect(client.isFetching()).toBe(0)

    act(() => root.unmount())
  })

  it('leaves out a class that meets elsewhere', async () => {
    const far = {
      ...listed,
      geometry: { ...listed.geometry!, coordinates: [place.longitude!, 51.57] as [number, number] },
    }
    const { root } = await mounted((seeded) =>
      seeded.setQueryData(geojsonQuery('en').queryKey, { ...mockGeojson, features: [far] }),
    )

    expect(found).toEqual([])

    act(() => root.unmount())
  })
})
