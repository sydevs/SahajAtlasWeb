// @vitest-environment jsdom
//
// A DOM because every case is a click that moves the router or the calendar store, and the
// view's answer is the re-render that follows. The decisions live in `CalendarHeader`'s
// closures, which no pure spec reaches. The clock is pinned: the calendar pages from today, and a
// spec reading the real date reds with nothing pushed (`docs/testing.md`).
//
// Deliberately no @testing-library/react. React exports `act`, and `createRoot` is enough.
import type { CalendarSourceEvent } from '@/lib/shape'
import type { DrawerControl } from '@/views/shared'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { type Location, MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CalendarView } from './CalendarView'

import { type Direction, DirectionProvider } from '@/components/atoms/direction'
import { useCalendarPosition } from '@/config/store'
import { InlineToolsProvider } from '@/hooks/use-inline-aside'
import { mockRegionNodes } from '@/mocks/regions'
import { DrawerControlContext, NO_DRAWER_CONTROL } from '@/views/shared'
import { regionsQuery } from '@/config/api'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const feed = vi.hoisted(() => ({ events: [] as CalendarSourceEvent[] }))

vi.mock('@/config/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/config/api')>()

  return {
    ...actual,
    default: { ...actual.default, getCalendarEvents: async () => feed.events },
  }
})

// A Friday, at noon so no zone the lane runs in moves it to another day.
const NOW = new Date(2026, 11, 4, 12)
const TODAY = '2026-12-04'

/** One online class, on a single day in January: after this month, inside the next. */
const onlineInJanuary: CalendarSourceEvent = {
  id: 1,
  title: 'Online Meditation',
  path: '/1',
  eventType: 'online',
  schedule: {
    firstDate: new Date('2027-01-12T12:00:00Z'),
    firstDate_tz: null,
    endTime: '13:00',
    recurrenceType: null,
    upcomingDates: [new Date('2027-01-12T12:00:00Z')],
  },
}

let seen: { location: Location; type: string }

function Probe() {
  seen = { location: useLocation(), type: useNavigationType() }

  return null
}

let container: HTMLDivElement
let tools: HTMLDivElement
let root: ReturnType<typeof createRoot>
let dismiss: ReturnType<typeof vi.fn<() => void>>

const mount = async (
  view: 'month' | 'week',
  entry: string | { pathname: string; search?: string; state?: unknown },
  direction: Direction = 'ltr',
) => {
  const client = new QueryClient()
  const control: DrawerControl = { ...NO_DRAWER_CONTROL, dismiss }

  client.setQueryData(regionsQuery('en').queryKey, mockRegionNodes)

  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[entry]}>
          <DrawerControlContext.Provider value={control}>
            <InlineToolsProvider value={tools}>
              <DirectionProvider dir={direction}>
                <CalendarView view={view} />
              </DirectionProvider>
            </InlineToolsProvider>
          </DrawerControlContext.Provider>
          <Probe />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}

const button = (name: string) => {
  const found = [...document.querySelectorAll('button')].find(
    (node) => (node.getAttribute('aria-label') ?? node.textContent?.trim()) === name,
  )

  if (!found) throw new Error(`no button named ${name}`)

  return found
}

const click = (name: string) => act(async () => button(name).click())

const dateLabel = () => button('Previous').nextElementSibling?.querySelector('button')?.textContent

const week = () => new URLSearchParams(seen.location.search).get('week')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  feed.events = []
  dismiss = vi.fn<() => void>()
  useCalendarPosition.setState({ date: null })
  container = document.createElement('div')
  tools = document.createElement('div')
  document.body.append(container, tools)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  tools.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the Month', () => {
  it('opens on this month, and never pages back before it', async () => {
    await mount('month', '/calendar')

    expect(dateLabel()).toBe('Dec 2026')
    expect(button('Previous').disabled).toBe(true)
  })

  it('opens a later month on its first day, and this month again on today', async () => {
    await mount('month', '/calendar')

    await click('Next')
    expect(dateLabel()).toBe('Jan 2027')
    expect(useCalendarPosition.getState().date).toBe('2027-01-01')
    expect(button('Previous').disabled).toBe(false)

    await click('Previous')
    expect(useCalendarPosition.getState().date).toBe(TODAY)
  })
})

describe('the Week', () => {
  it('opens on today, with no week in the address', async () => {
    await mount('month', '/calendar?region=london')

    await click('Week')

    expect(seen.location.pathname).toBe('/calendar/week')
    expect(week()).toBeNull()
    expect(new URLSearchParams(seen.location.search).get('region')).toBe('london')
  })

  it('writes the week it pages to, and drops it on the way back to this one', async () => {
    await mount('week', '/calendar/week')

    expect(dateLabel()).toBe('Next 7 days')
    expect(button('Previous').disabled).toBe(true)

    await click('Next')
    expect(week()).toBe('2026-12-11')

    await click('Previous')
    expect(week()).toBeNull()
  })

  it('hands its first day to the Month it switches to', async () => {
    await mount('week', '/calendar/week?week=2027-01-15')

    await click('Month')

    expect(seen.location.pathname).toBe('/calendar')
    expect(week()).toBeNull()
    expect(useCalendarPosition.getState().date).toBe('2027-01-15')
  })

  it('switches in place, keeping the depth Back reads', async () => {
    const state = { depth: 2, from: '/gb/greater-london/london' }

    await mount('month', { pathname: '/calendar', search: '?region=london', state })
    await click('Week')

    expect(seen.type).toBe('REPLACE')
    expect(seen.location.state).toEqual(state)
  })
})

describe('List', () => {
  it("steps back to the place's own list it was opened from", async () => {
    await mount('month', {
      pathname: '/calendar',
      search: '?region=london',
      state: { depth: 1, from: '/gb/greater-london/london' },
    })

    await click('List')

    expect(dismiss).toHaveBeenCalledOnce()
    expect(seen.location.pathname).toBe('/calendar')
  })

  it("opened from anywhere else, replaces the calendar with the place's list", async () => {
    await mount('month', '/calendar?region=london')

    await click('List')

    expect(dismiss).not.toHaveBeenCalled()
    expect(seen.type).toBe('REPLACE')
    expect(seen.location.pathname).toBe('/gb/greater-london/london')
  })

  it('carries the answers to that list, which they narrow there too', async () => {
    await mount('month', '/calendar?region=london&time=evening')

    await click('List')

    expect(seen.location.pathname).toBe('/gb/greater-london/london')
    expect(seen.location.search).toBe('?time=evening')
  })
})

describe("a phone month's arrow keys", () => {
  const chosen = () => container.querySelector('[data-date][aria-pressed="true"]')
  const press = (key: string) =>
    act(async () => {
      chosen()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    })

  it.each([
    ['ltr', 'ArrowRight'],
    ['rtl', 'ArrowLeft'],
  ] as const)('move to the next day toward the line’s end, %s', async (direction, forward) => {
    await mount('month', '/calendar', direction)
    expect(chosen()?.getAttribute('data-date')).toBe(TODAY)

    await press(forward)
    expect(chosen()?.getAttribute('data-date')).toBe('2026-12-05')

    await press(forward === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight')
    expect(chosen()?.getAttribute('data-date')).toBe(TODAY)
  })
})

describe('the time zone note', () => {
  it('shows only while an online class is on screen', async () => {
    feed.events = [onlineInJanuary]
    await mount('month', '/calendar')

    expect(container.textContent).not.toContain('Online class times are in your time zone')

    await click('Next')

    expect(container.textContent).toContain('Online class times are in your time zone')
  })
})
