import { describe, it, expect } from 'vitest'

import {
  calendarViewFromParams,
  calendarViewFromSearch,
  calendarViewToParams,
  isCalendarFullWidth,
} from './calendar-view'

describe('the view in the address', () => {
  it('reads the Week by name, and anything else as the Month', () => {
    expect(calendarViewFromParams(new URLSearchParams('view=week'))).toBe('week')
    expect(calendarViewFromParams(new URLSearchParams('view=list'))).toBe('month')
    expect(calendarViewFromParams(new URLSearchParams(''))).toBe('month')
  })

  it('reads the same answer off a raw query, leading `?` or not', () => {
    expect(calendarViewFromSearch('?region=gb&view=week')).toBe('week')
    expect(calendarViewFromSearch('view=week')).toBe('week')
    expect(calendarViewFromSearch('')).toBe('month')
  })

  it('writes the view and its week into the address, and leaves the dates filter alone', () => {
    const params = 'region=gb&dates=2026-12-01%2C2026-12-31'

    expect(calendarViewToParams('week', '2026-12-04', new URLSearchParams(params)).toString()).toBe(
      `${params}&view=week&week=2026-12-04`,
    )
    expect(
      calendarViewToParams('week', null, new URLSearchParams('week=2026-12-04')).toString(),
    ).toBe('view=week')
    expect(
      calendarViewToParams(
        'month',
        null,
        new URLSearchParams(`${params}&view=week&week=2026-12-04`),
      ).toString(),
    ).toBe(params)
  })
})

describe('isCalendarFullWidth', () => {
  it('is the calendar on top, wide, in its Month', () => {
    expect(isCalendarFullWidth('calendar', true, 'month')).toBe(true)
  })

  it('keeps the Week, a narrow widget and every other view at the panel width', () => {
    expect(isCalendarFullWidth('calendar', true, 'week')).toBe(false)
    expect(isCalendarFullWidth('calendar', false, 'month')).toBe(false)
    expect(isCalendarFullWidth('region', true, 'month')).toBe(false)
  })
})
