import { describe, it, expect } from 'vitest'

import {
  CALENDAR_PATH,
  CALENDAR_WEEK_PATH,
  calendarViewPath,
  canonicalCalendarRoute,
  isFullWidthCalendarView,
} from './calendar-view'

describe('the view in the route', () => {
  it('opens each view at its own address', () => {
    expect(calendarViewPath('month')).toBe('/calendar')
    expect(calendarViewPath('week')).toBe('/calendar/week')
  })
})

describe('canonicalCalendarRoute', () => {
  it('rewrites the legacy parameter to the Week’s route, keeping every other parameter', () => {
    expect(canonicalCalendarRoute('/calendar?view=week')).toBe('/calendar/week')
    expect(canonicalCalendarRoute('/calendar?region=gb&view=week&week=2026-12-29')).toBe(
      '/calendar/week?region=gb&week=2026-12-29',
    )
  })

  it('leaves every route that does not carry it alone', () => {
    expect(canonicalCalendarRoute('/calendar')).toBe('/calendar')
    expect(canonicalCalendarRoute(CALENDAR_WEEK_PATH)).toBe(CALENDAR_WEEK_PATH)
    expect(canonicalCalendarRoute('/calendar?view=list')).toBe('/calendar?view=list')
    expect(canonicalCalendarRoute('/calendar?region=gb')).toBe('/calendar?region=gb')
    expect(canonicalCalendarRoute('/gb/london')).toBe('/gb/london')
    expect(canonicalCalendarRoute('/')).toBe('/')
  })

  // The parameter names the calendar's own view, so it means nothing on another route — a region
  // called `view` is not reachable, but a filter spelled the same way on `/search` would be.
  it('reads the parameter on the calendar’s route alone', () => {
    expect(canonicalCalendarRoute('/search?view=week')).toBe('/search?view=week')
    expect(canonicalCalendarRoute('/calendar/filters?view=week')).toBe(
      '/calendar/filters?view=week',
    )
  })

  it('keeps a hash where the host page put one, and never invents a query', () => {
    expect(canonicalCalendarRoute('/calendar?view=week#top')).toBe('/calendar/week#top')
    expect(canonicalCalendarRoute(`${CALENDAR_PATH}?view=week&`)).toBe(CALENDAR_WEEK_PATH)
  })
})

describe('isFullWidthCalendarView', () => {
  it('is the Month on a wide widget, and nothing else', () => {
    expect(isFullWidthCalendarView(true, 'month')).toBe(true)
    expect(isFullWidthCalendarView(true, 'week')).toBe(false)
    expect(isFullWidthCalendarView(false, 'month')).toBe(false)
  })
})
