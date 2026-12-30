// @vitest-environment jsdom
//
// The form reads its session from a zustand store, whose server snapshot is always the empty
// one, so SSR markup cannot show a session a spec opened. This mounts the form instead.
import type { GeocodingFeature, GeocodingOptions } from '@mapbox/search-js-core'
import type { ListingDraft } from '@/lib/event-submission'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EventSubmissionForm } from './EventSubmissionForm'

import { geojsonQuery } from '@/config/api'
import { useListingDraft } from '@/config/store'
import { emptyDraft, featureToPlace } from '@/lib/event-submission'
import { viewerTimeZone } from '@/lib/time'
import { mockEvent } from '@/mocks/events'
import { mockGeojson } from '@/mocks/regions'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Picking a place is the geocoder's retrieve, stood in for here by capturing the callback the
// form hands it during render, beside the options that become the Mapbox request. What a pick
// did is read off the draft the store then holds.
const geocoder = vi.hoisted(() => ({
  retrieve: (_feature: unknown) => {},
  options: {} as Partial<GeocodingOptions>,
}))

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: ({
    onRetrieve,
    options,
  }: {
    onRetrieve: (feature: unknown) => void
    options: Partial<GeocodingOptions>
  }) => {
    geocoder.retrieve = onRetrieve
    geocoder.options = options

    return null
  },
}))
vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({}) }))
// A pick re-renders Place with its address. No pin under it here, as in CI: a developer's own
// `.env.local` token would draw one this mock has no map for.
vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', '')

// A pick of a building is answered by a permanent Geocoding lookup, and only that answer may be
// stored. Stubbing the lookup is what lets this file assert the draft the form ends up with.
const lookup = vi.hoisted(() => ({ address: vi.fn() }))

vi.mock('@/lib/geocode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/geocode')>()),
  buildingStreetAddress: lookup.address,
}))

const placeFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [-150, -60] },
  properties: {
    mapbox_id: 'dXJuOm1ieGFkcjoxMjM0',
    feature_type: 'address',
    name: '1 Far Away Road',
    coordinates: { longitude: -150, latitude: -60 },
    context: {},
  },
} as unknown as GeocodingFeature

/** The feed as the map loaded it, with one class at the picked place meeting in `zone`. */
const feedWith = (zone: string) => {
  const [listed] = mockGeojson.features

  return {
    ...mockGeojson,
    features: [
      {
        ...listed,
        geometry: placeFeature.geometry,
        properties: {
          ...listed.properties,
          schedule: { ...listed.properties.schedule!, firstDate_tz: zone },
        },
      },
    ],
  }
}

let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  root = createRoot(document.createElement('div'))
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

/**
 * Mounts Place over a session the store holds, as the view opens it; `base` makes it a
 * correction. `zoneNearby` puts a class at the picked place on the map, in that zone.
 */
const renderWhere = async (
  zoneNearby?: string,
  draft = emptyDraft('Pacific/Kiritimati'),
  base?: ListingDraft,
) => {
  const client = new QueryClient()

  if (zoneNearby) client.setQueryData(geojsonQuery('en').queryKey, feedWith(zoneNearby))
  useListingDraft.getState().start({ key: 'spec', entry: 'spec' }, { draft, base, step: 'where' })
  await act(async () =>
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <EventSubmissionForm event={base && mockEvent} path="/add" onClose={() => {}} />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  )
}

const held = () => useListingDraft.getState().draft!

/** The draft the store holds once `placeFeature` is picked. */
const pick = async (zoneNearby?: string, draft?: ListingDraft, base?: ListingDraft) => {
  await renderWhere(zoneNearby, draft, base)
  act(() => geocoder.retrieve(placeFeature))

  return held()
}

describe('EventSubmissionForm picking a place', () => {
  it('takes the zone of a nearby class', async () => {
    expect((await pick('Europe/London')).timeZone).toBe('Europe/London')
  })

  it('falls back to the visitor’s own zone, never a zone inferred for an earlier place', async () => {
    expect((await pick()).timeZone).toBe(viewerTimeZone())
  })

  // The schedule is read in the draft's zone, so a visitor's zone would move a corrected class.
  it('keeps a corrected class’s own zone where no nearby class lends one', async () => {
    const base = emptyDraft('America/Lima')

    expect((await pick(undefined, base, base)).timeZone).toBe('America/Lima')
  })

  // SahajCloud keeps the ids a proposal sends, and Mapbox allows storing one only from a
  // permanent lookup. The header field's half is `MapSearch.options.test.tsx`.
  it.each(['offline', 'online'] as const)(
    'asks for a storable answer for an %s class',
    async (type) => {
      await renderWhere(undefined, { ...emptyDraft('Pacific/Kiritimati'), eventType: type })

      expect(geocoder.options.permanent).toBe(true)
    },
  )

  // The building is how the visitor found the place; the street address is what is kept. Nothing
  // Search Box answered — its id, its context — may reach the address. Its name may reach the
  // building's own field, which the visitor sees and edits like anything they typed.
  it('stores the street address a picked building resolved to, and nothing of the building', async () => {
    const building = {
      syBuilding: true,
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: {
        name: 'Vancouver Central Library',
        place_formatted: 'Vancouver, British Columbia, Canada',
        full_address: '350 W Georgia St, Vancouver, British Columbia V6B 6B1, Canada',
      },
    } as unknown as GeocodingFeature

    lookup.address.mockResolvedValue(placeFeature)
    await renderWhere()
    act(() => geocoder.retrieve(building))
    await vi.waitFor(() => expect(held().address).not.toBeNull())

    const { address, venueName } = held()

    expect(address).toEqual(featureToPlace(placeFeature))
    expect(JSON.stringify(address)).not.toContain('Vancouver')
    expect(venueName).toBe('Vancouver Central Library')
  })

  // Only where the visitor has not named the building themselves; a correction's old name is the
  // old building's, so a new building replaces it.
  it('names the building it was picked by, unless the visitor typed a name of their own', async () => {
    const building = {
      syBuilding: true,
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: { name: 'Croydon Town Hall', full_address: 'Katharine St, Croydon' },
    } as unknown as GeocodingFeature
    const pickBuilding = async (draft: ListingDraft, base?: ListingDraft) => {
      await renderWhere(undefined, draft, base)
      act(() => geocoder.retrieve(building))
      await vi.waitFor(() => expect(held().address).not.toBeNull())

      return held()
    }
    const base = { ...emptyDraft('Europe/London'), venueName: 'Balham Library' }

    lookup.address.mockResolvedValue(placeFeature)

    expect((await pickBuilding(emptyDraft('Europe/London'))).venueName).toBe('Croydon Town Hall')
    expect((await pickBuilding(base)).venueName).toBe('Balham Library')
    expect((await pickBuilding(base, base)).venueName).toBe('Croydon Town Hall')
    expect((await pickBuilding({ ...base, venueName: 'Tooting Hall' }, base)).venueName).toBe(
      'Tooting Hall',
    )
  })

  // A new address is a new building: a correction drops the old building's name with it, unless
  // the visitor has already typed the new one.
  it('drops the old building with a corrected address, unless a new one is typed', async () => {
    const base = { ...emptyDraft('Europe/London'), venueName: 'Balham Library' }

    expect((await pick(undefined, base, base)).venueName).toBe('')
    expect((await pick(undefined, { ...base, venueName: 'Tooting Hall' }, base)).venueName).toBe(
      'Tooting Hall',
    )
    // A new listing keeps whatever the visitor typed.
    expect((await pick(undefined, base)).venueName).toBe('Balham Library')
  })
})
