import type { ReactNode } from 'react'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, it, expect, vi } from 'vitest'

import { EventListItem } from './EventListItem'

import { mockEventSlim } from '@/mocks/events'

// Node-only SSR assertions (see `docs/testing.md`). The card must be a
// valid direct child of the List's <ul>: an <li> wrapping the <Link>/<a>,
// not <a><li> (#65). This mocks the hooks and child that would otherwise
// pull in i18next, react-query (the online-event IP lookup), and the map
// controller. This test exercises the DOM nesting and the resolved class
// list, not visuals. MemoryRouter supplies the router context (internal
// Link and useSearchParams).
// The stub keeps each value beside its key, so the distance the card formatted stays readable.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      [key, ...Object.values(vars ?? {})].join(' '),
  }),
}))
// A pt-BR visitor's dates come out of `en-GB`, so the tag alone would turn their distances
// imperial. `formatRegion` carries where they actually are.
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-GB', formatRegion: 'BR' }),
}))
vi.mock('@/hooks/use-map-controller', () => ({
  useMapController: () => ({ highlightEvent: () => {} }),
}))
// Prefetch-on-hover pulls react-query and the config/api chain, which
// leads to i18next. Stub it out, so this stays a DOM-nesting-only SSR
// assertion.
vi.mock('@/hooks/use-prefetch-event', () => ({
  useHoverPrefetch: () => ({ enter: () => {}, leave: () => {} }),
}))
// The facts row itself is stubbed, but it renders the distance slot it is handed, so the card's
// own distance decision stays visible.
vi.mock('@/components/molecules/EventFacts', () => ({
  EventFacts: ({ distance }: { distance?: ReactNode }) => distance ?? null,
}))
// EventChips pulls the display resolver and i18n. The card's chips are not
// what this DOM-nesting test asserts. So stub it out, like EventFacts.
vi.mock('@/components/molecules/EventChips', () => ({
  EventChips: () => null,
}))

describe('EventListItem', () => {
  // With nothing searched, the list is still measured from the middle of the map, and
  // "5,652 km away" read as "from you".
  it('prints a distance only when the list says it means something', () => {
    const event = { ...mockEventSlim, distance: 12 }
    const render = (showDistance?: boolean) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <EventListItem event={event} showDistance={showDistance} />
        </MemoryRouter>,
      )

    expect(render()).toContain('event.display.distance_away')
    expect(render(false)).not.toContain('event.display.distance_away')
  })

  // The mocked locale is a pt-BR visitor's: the `en-GB` tag alone reads "7.5 mi".
  it('measures in the visitor region, not the format locale', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <EventListItem event={{ ...mockEventSlim, distance: 12 }} />
      </MemoryRouter>,
    )

    expect(html).toContain('12 km')
  })

  it('marks the anchor as the row, so the results list can focus a revealed card', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <EventListItem event={mockEventSlim} />
      </MemoryRouter>,
    )

    // DynamicEventsList queries `[data-event-row]`, to move focus onto the
    // first newly revealed card when a "show more" press unmounts its
    // button. JSX does not type-check hyphenated attributes. So this test
    // is the only thing standing between a rename here and focus silently
    // dropping to <body> there.
    expect(html).toContain('data-event-row')
  })

  it('ends in the list chevron, beside a left-aligned content column', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <EventListItem event={mockEventSlim} />
      </MemoryRouter>,
    )

    // The anchor's class attribute comes first (the <li> wrapper is bare),
    // then the content column's.
    const [row, column] = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1].split(' '))

    expect(row).toContain('items-center')
    // Inside the column nothing centres: the text stays left-aligned.
    expect(column).toContain('flex-col')
    expect(column).toContain('min-w-0')
    expect(column).not.toContain('items-center')
    expect(html).toMatch(/lucide-chevron-right[^>]*>[\s\S]*?<\/svg><\/a><\/li>$/)
  })
})
