import type { AgnosticFeedEvent } from '@/types'

import { describe, it, expect } from 'vitest'

import { isSampleKind, sampleEventPath } from './sample'

import { mockEventSlim } from '@/mocks/events'

const schedule = mockEventSlim.schedule!
const later = (weeks: number) =>
  schedule.upcomingDates!.map((date) => new Date(date.getTime() + weeks * 7 * 864e5))

const feedEvent = (id: number, overrides: Partial<AgnosticFeedEvent> = {}): AgnosticFeedEvent =>
  ({
    id,
    eventType: 'offline',
    languages: ['en'],
    address: mockEventSlim.address,
    schedule: { ...schedule, upcomingDates: later(id) },
    region: { id: 1 },
    webPath: `/gb/cambridge/${id}`,
    ...overrides,
  }) as AgnosticFeedEvent

describe('the sample class a translations preview opens', () => {
  it('is the soonest in-person class anyone can still sign up for', () => {
    const events = [feedEvent(3), feedEvent(1), feedEvent(2)]

    expect(sampleEventPath(events, 'event')).toBe('/gb/cambridge/1')
  })

  it.each([
    ['online', { eventType: 'online' }],
    ['full', { registrationsFull: true }],
    ['not yet checked', { verificationStage: 'unverified' }],
    ['inactive', { inactive: true }],
    ['over', { schedule: { ...schedule, upcomingDates: [] } }],
    ['on an unsafe path', { webPath: '//evil.example/1' }],
  ] as const)('passes over a class that is %s', (_, overrides) => {
    const events = [feedEvent(1, overrides as Partial<AgnosticFeedEvent>), feedEvent(2)]

    expect(sampleEventPath(events, 'event')).toBe('/gb/cambridge/2')
  })

  it('opens the sign-up form and the correction flow over that class', () => {
    expect(sampleEventPath([feedEvent(4)], 'register')).toBe('/gb/cambridge/4/register')
    expect(sampleEventPath([feedEvent(4)], 'correct')).toBe('/gb/cambridge/4/correct')
  })

  it('has nowhere to go when no class qualifies', () => {
    expect(sampleEventPath([feedEvent(1, { eventType: 'online' })], 'event')).toBeUndefined()
  })

  it('accepts only the kinds it can route, never an inherited name', () => {
    expect(['event', 'register', 'correct'].every(isSampleKind)).toBe(true)
    expect(isSampleKind('toString')).toBe(false)
    expect(isSampleKind(null)).toBe(false)
  })
})
