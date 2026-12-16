import type { ListingDraft, ListingStep } from '@/lib/event-submission'
import type { ReactNode } from 'react'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { EventSubmissionForm } from './EventSubmissionForm'

import { emptyDraft, featureToPlace, previewEvent } from '@/lib/event-submission'
import { EMPTY_SENDER } from '@/config/store'
import { mockEvent } from '@/mocks/events'

// Node-only SSR assertions (see `docs/testing.md`): which fields a correction offers, read
// through the whole form so the wiring is covered, not only the step.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', resolvedLanguage: 'en', on: () => {}, off: () => {} },
  }),
}))
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))
vi.mock('@mapbox/search-js-react', () => ({ Geocoder: () => null }))
// The pin's own map, stood in so the step can be rendered with a token: `PinMap`'s behaviour is
// `PinMap.test.tsx`'s, and what this file asks is whether the step draws one at all.
vi.mock('react-map-gl/mapbox', () => ({
  default: ({ children }: { children: ReactNode }) => <div data-pin-map>{children}</div>,
  Marker: ({ children }: { children: ReactNode }) => <>{children}</>,
  useMap: () => ({}),
}))

const ZONE = 'Europe/London'
const draft: ListingDraft = {
  ...emptyDraft(ZONE, ['de']),
  address: featureToPlace({
    type: 'Feature',
    id: 'address.1',
    geometry: { type: 'Point', coordinates: [13.4, 52.52] },
    properties: {
      mapbox_id: 'dXJuOm1ieGFkcjoxMjM0',
      feature_type: 'address',
      name: 'Hauptstraße 1',
      full_address: 'Hauptstraße 1, Berlin',
      coordinates: { longitude: 13.4, latitude: 52.52 },
      context: {},
    },
    // The geocoder's own shape is `Geocoder`'s business; this spec needs a placed address.
  } as never),
  venueName: 'Gemeindehaus',
  room: 'Saal B',
}

/** Ids the labels point at. */
const COPY_FIELDS = ['submit-description', 'submit-title']
const PLACE_FIELDS = ['submit-venue-name', 'submit-room']

const render = (step: ListingStep, translationFallback: string | null) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <EventSubmissionForm
          context={{
            path: '/add',
            pageUrl: 'https://host.example',
            locale: 'en',
            userAgent: 'Spec/1.0',
          }}
          correction={{ event: { ...mockEvent, translationFallback }, baseDraft: draft }}
          draft={draft}
          listing={previewEvent(draft, { path: '/add', title: '' })}
          sender={EMPTY_SENDER}
          sent={false}
          step={step}
          onChange={() => {}}
          onClose={() => {}}
          onSender={() => {}}
          onSent={() => {}}
          onStep={() => {}}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  )

describe('a correction to a class not held in the sender’s language', () => {
  it('offers no title or description, and offers both where the class is held in it', () => {
    const withheld = render('details', 'de')
    const offered = render('details', null)

    for (const field of COPY_FIELDS) {
      expect(withheld).not.toContain(`"${field}"`)
      expect(offered).toContain(`"${field}"`)
    }
  })

  // Owner decision (2026-12-12): a building's name and its room are facts about the place, not
  // copy, so a visitor may still correct them; the reviewer sees the sender's locale.
  it('still offers the building and the room', () => {
    const where = render('where', 'de')

    for (const field of PLACE_FIELDS) expect(where).toContain(`"${field}"`)
  })
})

// A tokenless build draws no pin, so the step must not promise one: the help line under the
// address is the pin's only where the map beneath it is really there. The playground's stories
// and the accessibility gate both build without a token.
describe('the help line under a picked address', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('promises the pin only where there is a token to draw it with', () => {
    vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', '')

    const tokenless = render('where', null)

    expect(tokenless).toContain('submit.where.address_help')
    expect(tokenless).not.toContain('submit.where.pin_help')
    expect(tokenless).not.toContain('data-pin-map')

    vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', 'pk.test')

    const drawn = render('where', null)

    expect(drawn).toContain('submit.where.pin_help')
    expect(drawn).toContain('data-pin-map')
  })
})
