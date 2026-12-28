import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'

import { EventFacts } from './EventFacts'
import { EventWhen } from './EventWhen'
import { EventWhere } from './EventWhere'

import { mockEvent, mockEventEnded, mockEventInactive, mockEventSlimOnline } from '@/mocks/events'

// Node-only SSR, as `EventCard.test.tsx` does it. `t` echoes the key with its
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

const Facts = EventFacts

const ROOM = 'Community Hall B'
const withRoom = { ...mockEvent, address: { ...mockEvent.address, room: ROOM } }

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

// `useFitSnap` measures a class's key-facts stop to the bottom of the marked row.
describe('EventFacts — the key-facts marker', () => {
  it('marks the page facts, and not a fact drawn alone', () => {
    const Alone = () => <EventWhere event={mockEvent} />

    expect(renderToStaticMarkup(<Facts event={mockEvent} />)).toContain('data-sheet-fold')
    expect(renderToStaticMarkup(<Alone />)).not.toContain('data-sheet-fold')
  })
})

// The page's values read in medium, as the wide page's do.
describe('EventFacts — weight', () => {
  const medium = (html: string) =>
    [...html.matchAll(/class="min-w-0 [^"]*"/g)].map(([value]) => value.includes('font-medium'))

  it('sets the page in medium, and the wide page adds its cost line', () => {
    expect(medium(renderToStaticMarkup(<Facts event={withRoom} />))).toEqual([true, true])
    expect(medium(renderToStaticMarkup(<Facts wide event={withRoom} />))).toEqual([
      true,
      true,
      true,
    ])
  })

  it('leaves the cost line to the wide page', () => {
    expect(renderToStaticMarkup(<Facts event={mockEvent} />)).not.toContain('fact_cost')
    expect(renderToStaticMarkup(<Facts wide event={mockEvent} />)).toContain('fact_cost_free')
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

  it.each([
    ['an online class', mockEventSlimOnline],
    ['an inactive listing', mockEventInactive],
  ])('gives %s no copy button', (_, event) => {
    const html = renderToStaticMarkup(<Facts event={event} />)

    expect(html).not.toContain('<button')
    expect(html).not.toContain('CB2 3QJ')
  })
})

describe('EventWhen and EventWhere — one fact alone', () => {
  const street = mockEvent.address?.street ?? ''
  const When = EventWhen
  const Where = EventWhere

  it('reads back the when fact alone', () => {
    const html = renderToStaticMarkup(<When event={withRoom} />)

    expect(html).not.toContain(street)
    expect(html).not.toContain(ROOM)
    expect(html).toContain('lucide-calendar-days')
  })

  it('reads back the where fact alone, room and all, with its address to copy', () => {
    const html = renderToStaticMarkup(<Where event={withRoom} />)

    expect(html).not.toContain('lucide-calendar-days')
    expect(html).toContain(ROOM)
    expect(html).toContain(street)
    expect(html).toContain('<button')
  })

  it('draws no where fact for an ended class', () => {
    expect(renderToStaticMarkup(<Where event={mockEventEnded} />)).toBe('')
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
