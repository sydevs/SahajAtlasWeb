import type { Event } from '@/types'

import { Settings } from 'luxon'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, it, expect, vi } from 'vitest'

import { EventFacts, type EventFactsProps } from './EventFacts'

import { EventChips } from '@/components/molecules/EventChips'
import { useEventDisplay, type DisplayableEvent } from '@/hooks/use-event-display'
import { mockEvent, mockEventInactive, mockEventSlimOnline } from '@/mocks/events'

// Node-only SSR, as `EventListItem.test.tsx` does it. `t` echoes the key with its
// `room` option, so the room line is distinguishable from the street line.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { room?: string }) =>
      options?.room ? `${key}:${options.room}` : key,
  }),
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({
    locale: 'en',
    formatLocale: 'en-US',
    languageCode: 'en',
    languageLabel: (code: string) => code,
  }),
}))

// A caller resolves the strings once and hands them down, as EventListItem does.
const Facts = ({
  event,
  ...props
}: Omit<EventFactsProps, 'strings'> & { event: DisplayableEvent }) => (
  <EventFacts {...props} strings={useEventDisplay(event)} />
)

const ROOM = 'Community Hall B'
const withRoom = { ...mockEvent, address: { ...mockEvent.address, room: ROOM } }
const NOT_PANEL = [['the list card and the summary that reuses it', 'card']] as const

describe('EventFacts — the room line (#316)', () => {
  it('leads the panel with the room, the whole address faded under it', () => {
    const html = renderToStaticMarkup(<Facts event={withRoom} />)

    expect(html).toContain(`<div>${ROOM}</div></div><div class="text-gray-11 font-normal"><button`)
    expect(html).toContain('<span>5 Market St, Cambridge CB2 3QJ<svg')
  })

  it('hangs the pin from the first line when the room stacks it', () => {
    const stacked = renderToStaticMarkup(<Facts event={withRoom} />)
    // A listing that hides its street names its town alone, on one line.
    const single = renderToStaticMarkup(<Facts event={mockEventInactive} />)
    // The location fact is the last item, so its alignment is the last one rendered.
    const pinItem = (html: string) => [...html.matchAll(/items-(start|center)/g)].at(-1)?.[0]

    expect(pinItem(stacked)).toBe('items-start')
    expect(pinItem(single)).toBe('items-center')
  })

  it.each(NOT_PANEL)('leaves %s without it', (_, surface) => {
    const html = renderToStaticMarkup(<Facts event={withRoom} surface={surface} />)

    expect(html).not.toContain(ROOM)
  })

  it.each([
    ['a class with no room', { ...mockEvent, address: { ...mockEvent.address, room: null } }],
    ['a blank room', { ...mockEvent, address: { ...mockEvent.address, room: '  ' } }],
    [
      'an online class',
      { ...mockEventSlimOnline, address: { ...mockEventSlimOnline.address, room: ROOM } },
    ],
    [
      'an inactive listing',
      { ...mockEventInactive, address: { ...mockEventInactive.address, room: ROOM } },
    ],
  ])('adds no line for %s', (_, event) => {
    expect(renderToStaticMarkup(<Facts event={event} />)).not.toContain(ROOM)
  })
})

describe('EventFacts — the building', () => {
  const VENUE = 'Quaker Meeting House'
  const withVenue = { ...withRoom, address: { ...withRoom.address, venueName: ` ${VENUE} ` } }

  it('names the building on the panel, above the room and the faded address', () => {
    const html = renderToStaticMarkup(<Facts event={withVenue} />)

    expect(html).toContain(
      `<div>${VENUE}</div><div>${ROOM}</div></div><div class="text-gray-11 font-normal"><button`,
    )
  })

  it('stacks the fact for a building with no room', () => {
    const event = { ...mockEvent, address: { ...mockEvent.address, venueName: VENUE } }
    const html = renderToStaticMarkup(<Facts event={event} />)

    expect(html).toContain(`<div>${VENUE}</div></div><div class="text-gray-11 font-normal"><button`)
    expect([...html.matchAll(/items-(start|center)/g)].at(-1)?.[0]).toBe('items-start')
  })

  it.each(NOT_PANEL)('leads %s with it, in place of the street', (_, surface) => {
    const html = renderToStaticMarkup(<Facts event={withVenue} surface={surface} />)

    expect(html).toContain(VENUE)
    expect(html).not.toContain(withVenue.address.street)
  })

  it.each([
    [
      'an online class',
      { ...mockEventSlimOnline, address: { ...mockEventSlimOnline.address, venueName: VENUE } },
    ],
    [
      'an inactive listing',
      { ...mockEventInactive, address: { ...mockEventInactive.address, venueName: VENUE } },
    ],
  ])('names no building for %s', (_, event) => {
    expect(renderToStaticMarkup(<Facts event={event} />)).not.toContain(VENUE)
  })
})

describe('EventFacts with EventChips — "Today" once', () => {
  afterEach(() => {
    Settings.now = () => Date.now()
  })

  // Wednesday 15 July 2026: noon in London, and the class meets at 18:30.
  const weekly: Event = {
    ...mockEvent,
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
  const oneOff: Event = {
    ...weekly,
    schedule: { ...weekly.schedule!, recurrenceType: null, weekdays: [] },
  }

  const Pair = ({ event, surface }: { event: Event; surface: 'page' | 'card' }) => {
    const strings = useEventDisplay(event)

    return (
      <>
        <EventFacts strings={strings} surface={surface} />
        <EventChips languages={event.languages} strings={strings} surface={surface} />
      </>
    )
  }

  it.each([
    ['a weekly card, as its chip', weekly, 'card'],
    ['a full weekly card, in its line', { ...weekly, registrationsFull: true }, 'card'],
    ['a one-off card, in its line', oneOff, 'card'],
    ['a weekly class page, in its line', weekly, 'page'],
    ['a one-off class page, in its line', oneOff, 'page'],
  ] as const)('on %s', (_, event, surface) => {
    Settings.now = () => Date.parse('2026-07-15T11:00:00Z')

    // The card and the class page each pair the facts with the chips, and say "Today" once.
    const html = renderToStaticMarkup(<Pair event={event} surface={surface} />)

    expect(html.split('event.display.chip_today')).toHaveLength(2)
  })
})

// `useFitSnap` measures a class's key-facts stop to the bottom of the marked row.
describe('EventFacts — the key-facts marker', () => {
  it('marks the panel facts', () => {
    expect(renderToStaticMarkup(<Facts event={mockEvent} />)).toContain('data-sheet-fold')
  })

  it('leaves the card facts unmarked', () => {
    expect(renderToStaticMarkup(<Facts event={mockEvent} surface="card" />)).not.toContain(
      'data-sheet-fold',
    )
  })
})

// The panel's values read in medium, as the wide page's do; the list card's stay regular.
describe('EventFacts — weight', () => {
  const medium = (html: string) =>
    [...html.matchAll(/class="min-w-0 [^"]*"/g)].map(([value]) => value.includes('font-medium'))

  it('sets the panel and the wide page in medium, and the card in regular', () => {
    expect(medium(renderToStaticMarkup(<Facts event={withRoom} />))).toEqual([true, true])
    expect(medium(renderToStaticMarkup(<Facts detailed event={withRoom} />))).toEqual([
      true,
      true,
      true,
    ])
    expect(medium(renderToStaticMarkup(<Facts event={withRoom} surface="card" />))).toEqual([
      false,
      false,
    ])
  })
})

// Above the registration form, the faded lines answer questions the form itself asks.
describe('EventFacts — hideSubtext', () => {
  const DISTANCE = '6.2 km from Cambridge'

  it.each([
    ['the distance', 'card', DISTANCE],
    ['the "Next session" line', 'page', 'event.display.next_session'],
  ] as const)('drops %s', (_, surface, line) => {
    const facts = (hideSubtext: boolean) =>
      renderToStaticMarkup(
        <Facts distance={DISTANCE} event={mockEvent} hideSubtext={hideSubtext} surface={surface} />,
      )

    expect(facts(false)).toContain(line)
    expect(facts(true)).not.toContain(line)
  })
})

describe('EventFacts — the address', () => {
  const full = '5 Market St, Cambridge CB2 3QJ'

  it('leads with the street, fades the rest under it, and copies the whole', () => {
    const html = renderToStaticMarkup(<Facts event={mockEvent} />)

    expect(html).toContain(`aria-label="event.a11y.copy_address: ${full}"`)
    // One button holds both lines, the icon following the faded line's last word. The comma is
    // unseen and the space after it is the separator an accessible-name check reads between the
    // lines, so a name holding "St, Cambridge" still contains what the button shows.
    expect(html).toContain(
      '<span class="block">5 Market St<span class="sr-only">,</span> </span>' +
        '<span class="block text-gray-11 font-normal">Cambridge CB2 3QJ<svg',
    )
    // A tap with a little movement would otherwise start a sheet drag and lose the click.
    expect(html).toMatch(
      /<button data-vaul-no-drag="true"[^>]*aria-label="event\.a11y\.copy_address/,
    )
  })

  it.each(NOT_PANEL)('keeps %s to plain street and town', (_, surface) => {
    const html = renderToStaticMarkup(<Facts event={mockEvent} surface={surface} />)

    expect(html).toContain('5 Market St, Cambridge')
    expect(html).not.toContain('CB2 3QJ')
    expect(html).not.toContain('<button')
  })

  it.each([
    ['an online class', mockEventSlimOnline],
    ['an inactive listing', mockEventInactive],
  ])('gives %s no copy button', (_, event) => {
    const html = renderToStaticMarkup(<Facts event={event} />)

    expect(html).not.toContain('<button')
    expect(html).not.toContain('CB2 3QJ')
  })
})

describe('EventFacts — one fact, and a preview', () => {
  const street = mockEvent.address?.street ?? ''

  it('reads back the when fact alone', () => {
    const html = renderToStaticMarkup(<Facts event={withRoom} only="when" />)

    expect(html).not.toContain(street)
    expect(html).not.toContain(ROOM)
    expect(html).toContain('lucide-calendar-days')
  })

  it('reads back the where fact alone, room and all', () => {
    const html = renderToStaticMarkup(<Facts event={withRoom} only="where" />)

    expect(html).not.toContain('lucide-calendar-days')
    expect(html).toContain(ROOM)
    expect(html).toContain(street)
  })

  it('gives a preview its address as text, with nothing to copy and no fold', () => {
    const live = renderToStaticMarkup(<Facts event={mockEvent} />)
    const preview = renderToStaticMarkup(<Facts preview event={mockEvent} />)

    expect(live).toContain('<button')
    expect(live).toContain('data-sheet-fold')
    expect(preview).not.toContain('<button')
    expect(preview).not.toContain('data-sheet-fold')
    expect(preview).toContain(street)
  })
})

describe('EventFacts — the language the place names came back in', () => {
  const VENUE = 'Gemeindehaus'
  const SAAL = 'Saal B'
  const notOffered = {
    ...mockEvent,
    address: { ...mockEvent.address, venueName: VENUE, room: SAAL },
    translationFallback: 'de',
  }

  it('marks the building and the room, and nothing else on the line', () => {
    const html = renderToStaticMarkup(<Facts event={notOffered} />)

    expect(html).toContain(`<div lang="de">${VENUE}</div>`)
    expect(html).toContain(`<div lang="de">${SAAL}</div>`)
    // The faded address under them is the street, town, state and country: not translatable copy.
    expect(html.match(/lang="de"/g)).toHaveLength(2)
  })

  it('marks neither where the class is held in the language read', () => {
    const html = renderToStaticMarkup(
      <Facts event={{ ...notOffered, translationFallback: null }} />,
    )

    expect(html).toContain(`<div>${VENUE}</div>`)
    expect(html).not.toContain('lang=')
  })
})
