import type { ListingDraft } from '@/lib/event-submission'
import type { ListingChecks } from '.'
import type { TextField } from './detect'

import { beforeAll, describe, expect, it } from 'vitest'

import { createListingChecks } from './checks'
import { loadScanLibraries } from './libraries'
import { isJoinLink } from './detect'

import { emptyDraft } from '@/lib/event-submission'

const base: ListingDraft = {
  ...emptyDraft('Europe/London', ['en']),
  address: {
    label: '10 Downing Street, London SW1A 2AA',
    street: '10 Downing Street',
    postCode: 'SW1A 2AA',
    city: 'London',
    location: {},
  },
  startTime: '19:30',
  endTime: '20:30',
  website: 'https://example.org/classes',
  onlineUrl: 'https://zoom.us/j/123',
  contactPhone: '+44 20 7946 0958',
}

let loaded: Record<string, ListingChecks>

beforeAll(async () => {
  loaded = {
    en: createListingChecks({
      locale: 'en',
      freeWords: [],
      libraries: await loadScanLibraries('en'),
    }),
    de: createListingChecks({
      locale: 'de-AT',
      // A translator writes ", " between words, so every entry after the first arrives padded.
      freeWords: ['kostenlos', ' gratis '],
      libraries: await loadScanLibraries('de-AT'),
    }),
    // No chrono-node language: patterns and Intl's weekday names alone.
    pl: createListingChecks({ locale: 'pl', freeWords: [] }),
  }
})

const check = (field: TextField, text: string, locale = 'en') =>
  loaded[locale].text(field, { ...base, [field]: text })

describe('what a one-line field may not hold', () => {
  it('errs on what cannot be meant, and warns on what could be', () => {
    expect(check('room', 'Hall B, 7pm')).toEqual({ errors: ['time'], warnings: [] })
    expect(check('room', 'Hall 2 at 7.30')).toEqual({ errors: [], warnings: ['time'] })
    expect(check('venueName', 'see www.example.org').errors).toEqual(['link'])
    expect(check('venueName', 'Tuesday Club')).toEqual({ errors: [], warnings: ['day'] })
    expect(check('title', 'Free Your Mind')).toEqual({ errors: [], warnings: ['free'] })
  })

  it('leaves room numbers, floors and ordinary names alone', () => {
    for (const text of ['Room 101', 'Studio 54', 'Room 7, 2nd floor', 'May Room', 'Room 1.05']) {
      expect(check('room', text), text).toEqual({ errors: [], warnings: [] })
    }
  })

  it("errs on the picked street or postcode, except in a person's name", () => {
    expect(check('venueName', '10 Downing Street hall').errors).toEqual(['address'])
    expect(check('title', 'Meditation, SW1A 2AA').errors).toEqual(['address'])
    expect(check('contactName', 'Ada of 10 Downing Street')).toEqual({ errors: [], warnings: [] })
  })

  it("errs on a phone number or an email in a person's name, and warns of a number elsewhere", () => {
    expect(check('contactName', 'Ada 020 7946 0958').errors).toEqual(['phone'])
    expect(check('contactName', 'ada@example.org').errors).toEqual(['email'])
    expect(check('room', 'Call 020 7946 0958')).toEqual({ errors: [], warnings: ['phone'] })
  })

  it("reads the visitor's language, by library where there is one and by pattern where not", () => {
    expect(check('room', 'Raum 3, Dienstag 19 Uhr', 'de').errors).toEqual(['time'])
    expect(check('room', 'Großer Saal, am Montag', 'de').warnings).toEqual(['day'])
    expect(check('title', 'Meditation kostenlos', 'de').warnings).toEqual(['free'])
    expect(check('title', 'Meditation gratis', 'de').warnings).toEqual(['free'])
    expect(check('room', 'Sala 2, wtorek', 'pl').warnings).toEqual(['day'])
    expect(check('room', 'Sala 2, 19:30', 'pl').errors).toEqual(['time'])
  })
})

describe('what the description holds', () => {
  it('errs on exact repeats of the time, the address, a link and the phone', () => {
    expect(
      check(
        'description',
        'We start at 7.30pm at 10 Downing Street. Book at example.org/classes or call 020 7946 0958.',
      ).errors,
    ).toEqual(['time', 'address', 'link', 'phone'])
  })

  it('only warns of details the listing does not already show', () => {
    expect(check('description', 'Doors open at 7pm every Tuesday. See other.org.')).toEqual({
      errors: [],
      warnings: ['link', 'time', 'day'],
    })
  })
})

describe('a join link in the website', () => {
  it('is refused when it is the join link or on a meeting service', () => {
    expect(isJoinLink('https://zoom.us/j/123', { onlineUrl: '' })).toBe(true)
    expect(isJoinLink('https://us02web.zoom.us/j/9', { onlineUrl: '' })).toBe(true)
    expect(isJoinLink('example.org/live/', { onlineUrl: 'https://example.org/live' })).toBe(true)
    expect(isJoinLink('https://example.org', { onlineUrl: 'https://zoom.us/j/1' })).toBe(false)
  })
})
