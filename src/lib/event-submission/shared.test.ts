import { describe, expect, it } from 'vitest'

import { isDate, isTime } from './shared'

describe('isDate', () => {
  it('takes a real calendar day written YYYY-MM-DD', () => {
    expect(isDate('2026-12-04')).toBe(true)
    expect(isDate('2024-02-29')).toBe(true)
  })

  it('refuses a day the calendar does not have, and any other shape', () => {
    expect(isDate('2026-02-30')).toBe(false)
    expect(isDate('2025-02-29')).toBe(false)
    expect(isDate('2026-13-01')).toBe(false)
    expect(isDate('26-12-04')).toBe(false)
    expect(isDate('')).toBe(false)
  })
})

describe('isTime', () => {
  it('takes HH:MM from 00:00 to 23:59', () => {
    expect(isTime('00:00')).toBe(true)
    expect(isTime('09:30')).toBe(true)
    expect(isTime('23:59')).toBe(true)
  })

  it('refuses seconds, a missing zero and an hour or minute out of range', () => {
    expect(isTime('09:30:00')).toBe(false)
    expect(isTime('9:30')).toBe(false)
    expect(isTime('24:00')).toBe(false)
    expect(isTime('09:60')).toBe(false)
    expect(isTime('')).toBe(false)
  })
})
