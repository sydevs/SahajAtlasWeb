import type { GeocodingFeature } from '@mapbox/search-js-core'
import type { ListingDraft } from '@/lib/event-submission'

import { describe, expect, it } from 'vitest'

import { createListingChecks } from './checks'
import { scheduleWarnings } from './validate'

import { emptyDraft, featureToPlace } from '@/lib/event-submission'

// By pattern alone: what blocks a step never waits for the libraries.
const checks = createListingChecks({ locale: 'en', freeWords: [] })
const stepErrors = (step: 'where' | 'when' | 'details', draft: ListingDraft, base?: ListingDraft) =>
  checks.step(step, draft, base)
const firstInvalidStep = checks.firstInvalid

// The two shapes Mapbox Geocoding v6 retrieves: an address, whose city, state and country sit
// in `context`, and a city, which is its own `place` layer. Only the fields the flow reads.
const addressFeature = {
  type: 'Feature',
  id: 'address.1',
  geometry: { type: 'Point', coordinates: [-0.1276, 51.5034] },
  properties: {
    mapbox_id: 'dXJuOm1ieGFkcjoxMjM0',
    feature_type: 'address',
    name: '10 Downing Street',
    full_address: '10 Downing Street, London SW1A 2AA, United Kingdom',
    coordinates: { longitude: -0.1276, latitude: 51.5034 },
    context: {
      address: { mapbox_id: 'dXJuOm1ieGFkcjoxMjM0', name: '10 Downing Street' },
      postcode: { mapbox_id: 'cG9zdGNvZGU', name: 'SW1A 2AA' },
      place: { mapbox_id: 'dXJuOm1ieHBsYzpBUVRC', name: 'London' },
      region: { mapbox_id: 'dXJuOm1ieHBsYzpBVFk=', name: 'England', region_code_full: 'GB-ENG' },
      country: { mapbox_id: 'dXJuOm1ieHBsYzpJdTA', name: 'United Kingdom', country_code: 'gb' },
    },
  },
} as unknown as GeocodingFeature

const cityFeature = {
  type: 'Feature',
  id: 'place.1',
  geometry: { type: 'Point', coordinates: [4.3517, 50.8503] },
  properties: {
    mapbox_id: 'dXJuOm1ieHBsYzpCcnU',
    feature_type: 'place',
    name: 'Brussels',
    full_address: 'Brussels, Belgium',
    coordinates: { longitude: 4.3517, latitude: 50.8503 },
    context: {
      region: { mapbox_id: 'dXJuOm1ieHBsYzpCQ1I', name: 'Brussels-Capital' },
      country: { mapbox_id: 'dXJuOm1ieHBsYzpCRQ', name: 'Belgium', country_code: 'be' },
    },
  },
} as unknown as GeocodingFeature

const inPerson = (overrides: Partial<ListingDraft> = {}): ListingDraft => ({
  ...emptyDraft('Europe/London', ['en']),
  address: featureToPlace(addressFeature),
  firstDate: '2026-11-03',
  startTime: '19:00',
  endTime: '20:30',
  repeats: 'weekly',
  weekdays: ['TU'],
  ...overrides,
})

const online = (overrides: Partial<ListingDraft> = {}): ListingDraft => ({
  ...inPerson(),
  eventType: 'online',
  address: null,
  onlineUrl: 'https://meet.example/abc',
  city: featureToPlace(cityFeature),
  timeZone: 'Europe/Brussels',
  ...overrides,
})

describe('stepErrors', () => {
  it('refuses to leave Where in person without an address', () => {
    expect(stepErrors('where', inPerson({ address: null }))).toEqual({ address: true })
    expect(stepErrors('where', inPerson())).toEqual({})
  })

  it('refuses an online class without a city, or without a web join link', () => {
    expect(stepErrors('where', online({ city: null }))).toEqual({ city: true })
    expect(stepErrors('where', online({ onlineUrl: 'meet.example' }))).toEqual({ onlineUrl: true })
    expect(stepErrors('where', online())).toEqual({})
  })

  it('keeps the stored join link when correcting a class that is already online', () => {
    const base = online({ onlineUrl: '' })

    // The widget never reads a join link, so a blank one on an online correction keeps it.
    expect(stepErrors('where', base, base)).toEqual({})
    expect(firstInvalidStep(base, base)).toBeNull()
    // A typed link is still checked, and a class becoming online must supply one.
    expect(stepErrors('where', online({ onlineUrl: 'nope' }), base)).toEqual({ onlineUrl: true })
    expect(stepErrors('where', online({ onlineUrl: '' }), inPerson())).toEqual({
      onlineUrl: true,
    })
  })

  it('needs the day, a first date and a start time, and nothing else on When', () => {
    expect(stepErrors('when', inPerson({ firstDate: '', startTime: '7pm' }))).toEqual({
      firstDate: true,
      startTime: true,
    })
    expect(stepErrors('when', inPerson({ weekdays: [] }))).toEqual({ weekdays: true })
    expect(stepErrors('when', inPerson({ repeats: 'once', weekdays: [] }))).toEqual({})
    expect(stepErrors('when', inPerson({ endTime: '' }))).toEqual({})
  })

  it('leaves the length optional, but needs an end time once one is asked for', () => {
    expect(stepErrors('when', inPerson({ customEnd: false, endTime: '' }))).toEqual({})
    expect(stepErrors('when', inPerson({ customEnd: true, endTime: '' }))).toEqual({
      endTime: true,
    })
    expect(stepErrors('when', inPerson({ customEnd: true, endTime: '21:00' }))).toEqual({})
  })

  it('needs a last date on or after the first once a repeating class ends on one', () => {
    const ending = { endsOn: true, firstDate: '2026-11-03' }

    expect(stepErrors('when', inPerson({ ...ending, endDate: '' }))).toEqual({ endDate: true })
    expect(stepErrors('when', inPerson({ ...ending, endDate: '2026-10-01' }))).toEqual({
      endDate: true,
    })
    expect(stepErrors('when', inPerson({ ...ending, endDate: '2026-11-03' }))).toEqual({})
    // A one-off's last day is the same switch, so it is asked too (below).
    expect(stepErrors('when', inPerson({ ...ending, repeats: 'once', endDate: '' }))).toEqual({
      endDate: true,
    })
    expect(stepErrors('when', inPerson({ endDate: '2026-10-01' }))).toEqual({})
  })

  it('refuses a building or a room only for what is surely misplaced', () => {
    expect(stepErrors('where', inPerson({ room: 'Upstairs 7.30pm' }))).toEqual({ room: true })
    expect(stepErrors('where', inPerson({ venueName: 'see www.example.org' }))).toEqual({
      venueName: true,
    })
    // "free" and a floor number only ever warn.
    expect(stepErrors('where', inPerson({ room: 'Free entry, Room 7, 2nd floor' }))).toEqual({})
    // An online class has no room to check.
    expect(stepErrors('where', online({ room: '19:30' }))).toEqual({})
  })

  it("refuses a join link as the website, and a phone number as the contact's name", () => {
    expect(stepErrors('details', inPerson({ website: 'https://zoom.us/j/1' }))).toEqual({
      joinLink: true,
    })
    expect(
      stepErrors(
        'details',
        inPerson({ showContact: true, contactName: 'Ada 07700 900123', contactPhone: '1' }),
      ),
    ).toEqual({ contactName: true })
  })

  it('needs a language on Details, and refuses a website that is not a web address', () => {
    expect(stepErrors('details', inPerson({ languages: [] }))).toEqual({ languages: true })
    expect(stepErrors('details', inPerson({ website: 'oxford.example' }))).toEqual({
      website: true,
    })
    expect(stepErrors('details', inPerson({ website: 'https://oxford.example' }))).toEqual({})
    expect(stepErrors('details', inPerson({ website: '' }))).toEqual({})
    expect(firstInvalidStep(inPerson({ website: 'oxford.example' }))).toBe('details')
  })

  it('needs a name and a phone for a contact shown on the listing, and an email that is one', () => {
    const shown = { showContact: true, contactName: 'Ada', contactPhone: '020 7946 0000' }

    expect(stepErrors('details', inPerson(shown))).toEqual({})
    expect(
      stepErrors('details', inPerson({ ...shown, contactName: ' ', contactPhone: '' })),
    ).toEqual({ contactName: true, contactPhone: true })
    expect(stepErrors('details', inPerson({ ...shown, contactEmail: 'ada@' }))).toEqual({
      contactEmail: true,
    })
    // Hidden, nothing about a contact is asked.
    expect(
      stepErrors(
        'details',
        inPerson({ showContact: false, contactName: '', contactEmail: 'ada@' }),
      ),
    ).toEqual({})
  })

  it('names the first step a submit would be refused at', () => {
    expect(firstInvalidStep(online({ city: null }))).toBe('where')
    expect(firstInvalidStep(inPerson({ startTime: '' }))).toBe('when')
    expect(firstInvalidStep(inPerson())).toBeNull()
  })

  it('holds a correction only to what its own edit refused', () => {
    // A published class with no schedule can still have its phone number fixed.
    const base = inPerson({ firstDate: '', startTime: '' })

    expect(firstInvalidStep({ ...base, contactPhone: '020 7946 0000' }, base)).toBeNull()
    expect(firstInvalidStep({ ...base, showContact: true, contactName: 'Ada' }, base)).toBe(
      'details',
    )
  })

  it('refuses a correction that turns the end time on and leaves it empty', () => {
    const base = inPerson({ customEnd: false, endTime: '' })

    expect(firstInvalidStep({ ...base, customEnd: true }, base)).toBe('when')
  })
})

describe('a schedule that is allowed but rarely meant', () => {
  const at = {
    firstDate: '2026-12-08',
    startTime: '19:00',
    endTime: '20:00',
    customEnd: false,
    repeats: 'weekly' as const,
    endsOn: false,
  }
  const today = '2026-12-02'

  it("warns of a new class's first date in the past or over a year ahead", () => {
    expect(scheduleWarnings({ ...at, firstDate: '2026-11-30' }, { today, isNew: true })).toEqual({
      firstDate: 'past',
    })
    expect(scheduleWarnings({ ...at, firstDate: '2028-01-04' }, { today, isNew: true })).toEqual({
      firstDate: 'far',
    })
    expect(scheduleWarnings({ ...at, firstDate: '2020-01-07' }, { today, isNew: false })).toEqual(
      {},
    )
  })

  it('warns of a session that ends as it starts, or runs past four hours', () => {
    expect(
      scheduleWarnings({ ...at, endTime: '19:00', customEnd: true }, { today, isNew: true }),
    ).toEqual({ length: 'none' })
    expect(scheduleWarnings({ ...at, endTime: '23:30' }, { today, isNew: true })).toEqual({
      length: 'long',
    })
    expect(scheduleWarnings(at, { today, isNew: true })).toEqual({})
    // A day of a retreat runs long on purpose.
    expect(
      scheduleWarnings(
        { ...at, endTime: '17:00', startTime: '10:00', repeats: 'once', endsOn: true },
        { today, isNew: true },
      ),
    ).toEqual({})
  })
})

describe("a one-off's last day", () => {
  const once = (endDate: string) =>
    inPerson({ repeats: 'once', weekdays: [], firstDate: '2027-01-08', endsOn: true, endDate })

  it('comes after its first, where a repeating class may end the day it starts', () => {
    expect(stepErrors('when', once('2027-01-08'))).toEqual({ endDate: true })
    expect(stepErrors('when', once('2027-01-09'))).toEqual({})
    expect(
      stepErrors(
        'when',
        inPerson({ firstDate: '2027-01-08', endsOn: true, endDate: '2027-01-08' }),
      ),
    ).toEqual({})
  })
})
