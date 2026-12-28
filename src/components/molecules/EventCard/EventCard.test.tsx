import type { Event, EventSlim } from '@/types'

import { Settings } from 'luxon'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EventCard, type EventCardProps } from './EventCard'

import { EventFacts } from '@/components/molecules/EventFacts'
import {
  mockEvent,
  mockEventSlim,
  mockEventSlimOnline,
  mockEventStartedCourse,
} from '@/mocks/events'
import { countResolves } from '@/test-support/count-resolves'

// Node-only SSR assertions (`docs/testing.md`) over the real facts and chips. The stub keeps each
// `t` option beside its key, so the distance line reads. The mocks keep out i18next, react-query
// (the prefetch) and the map controller. A pt-BR visitor: `formatRegion` says BR, while the
// format tag reads `en-GB`.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      [key, ...Object.values(vars ?? {})].join(' '),
  }),
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({
    locale: 'en',
    formatLocale: 'en-GB',
    formatRegion: 'BR',
    languageCode: 'en',
    languageLabel: (code: string) => code,
  }),
}))
vi.mock('@/hooks/use-map-controller', () => ({
  useMapController: () => ({ highlightEvent: () => {} }),
}))
vi.mock('@/hooks/use-prefetch-event', () => ({
  useHoverPrefetch: () => ({ enter: () => {}, leave: () => {} }),
}))

const row = (props: Partial<EventCardProps> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <EventCard event={mockEventSlim} {...props} />
    </MemoryRouter>,
  )
const boxed = (event: EventSlim | Event = mockEventSlim) =>
  renderToStaticMarkup(<EventCard boxed event={event} />)

const ROOM = 'Community Hall B'
const VENUE = 'Quaker Meeting House'

describe('EventCard — the list row', () => {
  // The card must be a valid direct child of the List's <ul>, an <li> wrapping the <Link>/<a>,
  // not <a><li> (#65).
  it('ends in the list chevron, beside a left-aligned content column', () => {
    const html = row()
    // The anchor's class attribute comes first (the <li> wrapper is bare), then the column's.
    const [anchor, column] = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1].split(' '))

    expect(html).toMatch(/^<li><a /)
    expect(anchor).toContain('items-center')
    expect(column).toContain('flex-col')
    expect(column).toContain('min-w-0')
    expect(column).not.toContain('items-center')
    expect(html).toMatch(/lucide-chevron-right[^>]*>[\s\S]*?<\/svg><\/a><\/li>$/)
  })

  // DynamicEventsList queries `[data-event-row]` to move focus onto the first newly revealed card
  // when a "show more" press unmounts its button. JSX does not type-check hyphenated attributes,
  // so this is the only thing between a rename here and focus silently dropping to <body> there.
  it('marks the anchor as the row, so the results list can focus a revealed card', () => {
    expect(row()).toContain('data-event-row')
  })

  it('clamps the title to two lines', () => {
    const html = row()

    expect(html).toContain('line-clamp-2')
    expect(html).not.toContain('bg-gray-2')
  })

  it('tags an online class after its title, flowing as text', () => {
    const html = row({ event: mockEventSlimOnline })
    const tag = /<span class="([^"]*)"><span[^>]*>common\.format\.online</.exec(html)?.[1]

    expect(html.indexOf('>common.format.online<')).toBeGreaterThan(
      html.indexOf(mockEventSlimOnline.title),
    )
    expect(row()).not.toContain('>common.format.online<')
    // Safari's line clamp draws "…" after an atomic inline box that ends the last line.
    expect(tag?.split(' ')).toContain('inline')
    expect(tag?.split(' ')).not.toContain('inline-flex')
  })

  it('prints the distance a class carries, once it is far enough to matter', () => {
    const event = { ...mockEventSlim, distance: 12 }

    expect(row({ event })).toContain('search.results.distance_away')
    expect(row({ event: { ...event, distance: undefined } })).not.toContain(
      'search.results.distance_away',
    )
    expect(row({ event: { ...event, distance: 2 } })).not.toContain('search.results.distance_away')
    expect(row({ event: { ...mockEventSlimOnline, distance: 12 } })).not.toContain(
      'search.results.distance_away',
    )
  })

  it('names the searched place in the distance', () => {
    expect(
      row({ event: { ...mockEventSlim, distance: 12 }, searchedPlace: 'Cambridge' }),
    ).toContain('search.results.distance_from_place')
  })

  // The tag alone reads "7.5 mi".
  it('measures in the visitor region, not the format locale', () => {
    expect(row({ event: { ...mockEventSlim, distance: 12 } })).toContain('12 km')
  })

  it('reads the card facts, with no "Next session" line the class page carries', () => {
    const page = renderToStaticMarkup(<PageFacts />)

    expect(page).toContain('event.display.next_session')
    expect(row()).not.toContain('event.display.next_session')
  })

  it('shows neither the room nor the postcode a card has no use for', () => {
    const event = { ...mockEventSlim, address: { ...mockEventSlim.address, room: ROOM } }
    const html = row({ event })

    expect(html).not.toContain(ROOM)
    expect(html).toContain('5 Market St, Cambridge')
    expect(html).not.toContain('CB2 3QJ')
    expect(html).not.toContain('<button')
  })

  it('leads with the building, in place of the street', () => {
    const address = { ...mockEventSlim.address, venueName: VENUE }
    const html = row({ event: { ...mockEventSlim, address } })

    expect(html).toContain(VENUE)
    expect(html).not.toContain(mockEventSlim.address?.street)
  })

  it('sets its values in regular weight, which the class page sets in medium', () => {
    const medium = [...row().matchAll(/class="min-w-0 [^"]*"/g)].map(([v]) =>
      v.includes('font-medium'),
    )

    expect(medium).toEqual([false, false])
  })
})

const PageFacts = () => <EventFacts event={mockEvent} />

describe('EventCard — boxed', () => {
  it('draws the whole title in a box, never a link', () => {
    const html = boxed()

    expect(html).toContain('bg-gray-2')
    expect(html).not.toContain('line-clamp-2')
    expect(html).not.toContain('<a')
    expect(html).not.toContain('<li')
    expect(html).toContain(mockEventSlim.title)
  })

  it('drops the faded second lines, above a form that asks for the date', () => {
    // A course already under way fades "Started …" under its date.
    expect(row({ event: mockEventStartedCourse })).toContain('event.display.started_on')
    expect(boxed(mockEventStartedCourse)).not.toContain('event.display.started_on')
  })
})

describe('EventCard — one resolve', () => {
  let resolves: ReturnType<typeof countResolves>

  beforeEach(() => {
    resolves = countResolves()
  })
  afterEach(() => resolves.restore())

  it('resolves a list card once, for its lines and its chips together', () => {
    row({ event: { ...mockEvent } })

    expect(resolves.count).toBe(1)
  })
})

describe('EventCard — "Today" once', () => {
  afterEach(() => {
    Settings.now = () => Date.now()
  })

  // Wednesday 15 July 2026: noon in London, and the class meets at 18:30.
  const weekly: EventSlim = {
    ...mockEventSlim,
    registrationsFull: false,
    schedule: {
      firstDate: new Date('2026-07-01T17:30:00Z'),
      firstDate_tz: 'Europe/London',
      endTime: '20:00',
      recurrenceType: 'WEEKLY',
      interval: 1,
      weekdays: ['WE'],
      upcomingDates: [new Date('2026-07-15T17:30:00Z'), new Date('2026-07-22T17:30:00Z')],
    },
  }
  const oneOff: EventSlim = {
    ...weekly,
    schedule: { ...weekly.schedule!, recurrenceType: null, weekdays: [] },
  }

  it.each([
    ['a weekly card, as its chip', weekly],
    ['a full weekly card, in its line', { ...weekly, registrationsFull: true }],
    ['a one-off card, in its line', oneOff],
  ])('on %s', (_, event) => {
    Settings.now = () => Date.parse('2026-07-15T11:00:00Z')

    expect(row({ event }).split('event.display.chip_today')).toHaveLength(2)
  })
})

describe('EventCard — the viewer language', () => {
  const languages = (list: string[]) => row({ event: { ...mockEventSlim, languages: list } })

  it("names every language, the viewer's own included, unless it is the only one", () => {
    expect(languages(['en', 'fr'])).toContain('>en, fr<')
    expect(languages(['fr'])).toContain('>fr<')
    expect(languages(['en'])).not.toContain('text-secondary')
    expect(languages(['en-GB'])).not.toContain('text-secondary')
  })
})
