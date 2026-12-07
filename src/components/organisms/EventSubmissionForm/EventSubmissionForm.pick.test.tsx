import type { GeocodingFeature, GeocodingOptions } from '@mapbox/search-js-core'
import type { ListingDraft } from '@/lib/event-submission'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { EventSubmissionForm } from './EventSubmissionForm'

import { emptyDraft, featureToPlace, previewEvent } from '@/lib/event-submission'
import { mockEvent } from '@/mocks/events'
import { EMPTY_SENDER } from '@/config/store'
import { viewerTimeZone } from '@/lib/time'

// Picking a place is the geocoder's retrieve, stood in for here by capturing the callback the
// form hands it during render, beside the options that become the Mapbox request.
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

const renderWhere = (
  zoneNearby: string | undefined,
  onChange: (patch: Partial<ListingDraft>) => void,
  draft = emptyDraft('Pacific/Kiritimati'),
  base?: ListingDraft,
) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <EventSubmissionForm
          context={{ path: '/add', pageUrl: 'https://host.example', locale: 'en', userAgent: 'x' }}
          correction={base && { event: mockEvent, baseDraft: base }}
          draft={draft}
          listing={previewEvent(draft, { path: '/add', title: '' })}
          sender={EMPTY_SENDER}
          sent={false}
          step="where"
          timeZoneFor={() => zoneNearby}
          onChange={onChange}
          onClose={() => {}}
          onSender={() => {}}
          onSent={() => {}}
          onStep={() => {}}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  )

const pick = (zoneNearby: string | undefined, draft?: ListingDraft, base?: ListingDraft) => {
  const onChange = vi.fn()

  renderWhere(zoneNearby, onChange, draft, base)
  geocoder.retrieve(placeFeature)

  return onChange.mock.calls[0][0]
}

describe('EventSubmissionForm picking a place', () => {
  it('takes the zone of a nearby class', () => {
    expect(pick('Europe/London').timeZone).toBe('Europe/London')
  })

  it('falls back to the visitor’s own zone, never a zone inferred for an earlier place', () => {
    expect(pick(undefined).timeZone).toBe(viewerTimeZone())
  })

  // The schedule is read in the draft's zone, so a visitor's zone would move a corrected class.
  it('keeps a corrected class’s own zone where no nearby class lends one', () => {
    const base = emptyDraft('America/Lima')

    expect(pick(undefined, base, base).timeZone).toBe('America/Lima')
  })

  // SahajCloud keeps the ids a proposal sends, and Mapbox allows storing one only from a
  // permanent lookup. The header field's half is `MapSearch.options.test.tsx`.
  it.each(['offline', 'online'] as const)('asks for a storable answer for an %s class', (type) => {
    renderWhere(undefined, () => {}, { ...emptyDraft('Pacific/Kiritimati'), eventType: type })

    expect(geocoder.options.permanent).toBe(true)
  })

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
    const onChange = vi.fn()

    lookup.address.mockResolvedValue(placeFeature)
    renderWhere(undefined, onChange)
    geocoder.retrieve(building)
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled())

    const { address, venueName } = onChange.mock.calls[0][0]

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
      const onChange = vi.fn()

      renderWhere(undefined, onChange, draft, base)
      geocoder.retrieve(building)
      await vi.waitFor(() => expect(onChange).toHaveBeenCalled())

      return onChange.mock.calls[0][0]
    }
    const base = { ...emptyDraft('Europe/London'), venueName: 'Balham Library' }

    lookup.address.mockResolvedValue(placeFeature)

    expect((await pickBuilding(emptyDraft('Europe/London'))).venueName).toBe('Croydon Town Hall')
    expect(await pickBuilding(base)).not.toHaveProperty('venueName')
    expect((await pickBuilding(base, base)).venueName).toBe('Croydon Town Hall')
    expect(await pickBuilding({ ...base, venueName: 'Tooting Hall' }, base)).not.toHaveProperty(
      'venueName',
    )
  })

  // A new address is a new building: a correction drops the old building's name with it, unless
  // the visitor has already typed the new one.
  it('drops the old building with a corrected address, unless a new one is typed', () => {
    const base = { ...emptyDraft('Europe/London'), venueName: 'Balham Library' }

    expect(pick(undefined, base, base).venueName).toBe('')
    expect(pick(undefined, { ...base, venueName: 'Tooting Hall' }, base)).not.toHaveProperty(
      'venueName',
    )
    // A new listing keeps whatever the visitor typed.
    expect(pick(undefined, base)).not.toHaveProperty('venueName')
  })
})
