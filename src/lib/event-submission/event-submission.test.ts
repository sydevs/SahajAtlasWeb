import type { GeocodingFeature } from '@mapbox/search-js-core'
import type { Event } from '@/types'

import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'

import {
  type ListingDraft,
  buildEventSubmission,
  diffPatch,
  draftToPatch,
  draftPreviewSchedule,
  draftLocation,
  emptyDraft,
  eventToDraft,
  featureToPlace,
  nearestTimeZone,
  newListingPatch,
  openListing,
  placeReadBack,
  previewEvent,
  previewSessions,
  searchProximity,
  endAfter,
  firstDateOnDays,
  firstDateOptions,
  monthlyOptions,
  resolvedMonthlyBy,
  sessionMinutes,
} from '.'

import { EVENT_SUBMISSION_FIELDS } from '@/config/api/event-submission'
import { hasApproximatePlace } from '@/lib/shape'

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

describe('featureToPlace', () => {
  it('keeps an address its own id, and takes its city, state and country from context', () => {
    const place = featureToPlace(addressFeature)

    expect(place.mapboxId).toBe('dXJuOm1ieGFkcjoxMjM0')
    expect(place.location).toEqual({
      placeId: 'dXJuOm1ieHBsYzpBUVRC',
      regionId: 'dXJuOm1ieHBsYzpBVFk=',
      countryId: 'dXJuOm1ieHBsYzpJdTA',
    })
    expect(place).toMatchObject({
      street: '10 Downing Street',
      postCode: 'SW1A 2AA',
      city: 'London',
      region: 'GB-ENG',
      country: 'GB',
      latitude: 51.5034,
      longitude: -0.1276,
    })
  })

  it('makes a picked city its own place layer', () => {
    // A city names itself by its own id, not by a `context.place` it does not have.
    expect(featureToPlace(cityFeature).location).toEqual({
      placeId: 'dXJuOm1ieHBsYzpCcnU',
      regionId: 'dXJuOm1ieHBsYzpCQ1I',
      countryId: 'dXJuOm1ieHBsYzpCRQ',
    })
  })

  // A building with no house number is picked as its street, which must still read as a street:
  // a class with none shows only its town and offers no directions.
  it('takes a picked street as the street line', () => {
    const street = {
      ...addressFeature,
      properties: {
        ...addressFeature.properties,
        feature_type: 'street',
        name: 'Katharine Street',
      },
    } as GeocodingFeature

    expect(featureToPlace(street)).toMatchObject({ street: 'Katharine Street', city: 'London' })
  })
})

describe('a new listing', () => {
  it('sends the address id in the address group, and the layers above it as location', () => {
    const { proposed, location, event } = buildEventSubmission(inPerson())

    expect(proposed.address?.mapboxId).toBe('dXJuOm1ieGFkcjoxMjM0')
    expect(location).toEqual({
      placeId: 'dXJuOm1ieHBsYzpBUVRC',
      regionId: 'dXJuOm1ieHBsYzpBVFk=',
      countryId: 'dXJuOm1ieHBsYzpJdTA',
    })
    expect(event).toBeUndefined()
  })

  it('sends an online class its city as location.placeId, and no address', () => {
    const { proposed, location } = buildEventSubmission(online())

    expect(location.placeId).toBe('dXJuOm1ieHBsYzpCcnU')
    expect(proposed).not.toHaveProperty('address')
    expect(proposed.onlineUrl).toBe('https://meet.example/abc')
  })

  it('carries only proposable Events fields, and never region or regionHint', () => {
    const { proposed } = buildEventSubmission(
      inPerson({ title: 'Evening meditation', contactPhone: '123', website: 'https://a.example' }),
    )

    for (const key of Object.keys(proposed)) {
      expect(EVENT_SUBMISSION_FIELDS as readonly string[]).toContain(key)
    }
    expect(proposed).not.toHaveProperty('region')
    expect(proposed).not.toHaveProperty('regionHint')
  })

  it('leaves out every field the visitor left blank', () => {
    const proposed = newListingPatch(inPerson())

    expect(proposed).not.toHaveProperty('contactPhone')
    expect(proposed).not.toHaveProperty('title')
    expect(proposed.address).not.toHaveProperty('room')
    expect(proposed.schedule).not.toHaveProperty('untilDate')
  })

  it('stores the first session as the instant it is in the class zone', () => {
    const schedule = newListingPatch(inPerson({ timeZone: 'America/New_York' })).schedule

    // 19:00 in New York on 3 Nov 2026 (EST, UTC-5).
    expect(schedule?.firstDate).toBe('2026-11-04T00:00:00.000Z')
    expect(schedule?.firstDate_tz).toBe('America/New_York')
  })

  it('repeats weekly on the first session weekday, monthly on its date, or not at all', () => {
    // 3 Nov 2026 is a Tuesday.
    expect(newListingPatch(inPerson()).schedule).toMatchObject({
      recurrenceType: 'WEEKLY',
      interval: 1,
      weekdays: ['TU'],
    })
    expect(newListingPatch(inPerson({ repeats: 'monthly' })).schedule).toMatchObject({
      recurrenceType: 'MONTHLY',
      monthlyMode: 'date',
      monthDay: 3,
    })
    expect(newListingPatch(inPerson({ repeats: 'once' })).schedule).not.toHaveProperty(
      'recurrenceType',
    )
  })

  it('ends a repeating class on its end date, and only when it is switched on', () => {
    expect(
      newListingPatch(inPerson({ endsOn: true, endDate: '2027-06-30' })).schedule,
    ).toMatchObject({ endingType: 'until' })
    expect(newListingPatch(inPerson({ endDate: '2027-06-30' })).schedule).not.toHaveProperty(
      'endingType',
    )
  })

  // Payload's own day picker stores noon UTC, and SahajCloud reads the day back in UTC, so a
  // course in the Americas ends on the day chosen, not the one before.
  it('sends the last date as noon UTC on that day, in every zone', () => {
    for (const timeZone of ['America/Los_Angeles', 'Pacific/Auckland', 'Europe/London']) {
      expect(
        newListingPatch(inPerson({ timeZone, endsOn: true, endDate: '2026-11-30' })).schedule
          ?.untilDate,
      ).toBe('2026-11-30T12:00:00.000Z')
    }
  })

  it('meets on every day chosen, every so many weeks', () => {
    expect(
      newListingPatch(inPerson({ weekdays: ['MO', 'WE'], interval: 2 })).schedule,
    ).toMatchObject({ recurrenceType: 'WEEKLY', interval: 2, weekdays: ['MO', 'WE'] })
  })

  it("repeats monthly on its weekday, or the month's last one, when asked", () => {
    // 3 Nov 2026 is the first Tuesday; 24 Nov the last.
    expect(
      newListingPatch(inPerson({ repeats: 'monthly', monthlyBy: 'weekday' })).schedule,
    ).toMatchObject({ monthlyMode: 'weekday', weekNumber: '1', weekdayOfMonth: 'TU' })
    expect(
      newListingPatch(inPerson({ repeats: 'monthly', monthlyBy: 'last', firstDate: '2026-11-24' }))
        .schedule,
    ).toMatchObject({ monthlyMode: 'weekday', weekNumber: '-1', weekdayOfMonth: 'TU' })
  })

  it("sends the building as the address's venue name", () => {
    const patch = newListingPatch(inPerson({ venueName: 'Balham Library' }))

    expect(patch.address).toMatchObject({ venueName: 'Balham Library' })
  })

  it('sends a contact only while it is switched on', () => {
    const contact = { contactName: 'Ada', contactPhone: '020', contactEmail: 'ada@example.org' }

    expect(newListingPatch(inPerson({ ...contact, showContact: true }))).toMatchObject(contact)
    expect(newListingPatch(inPerson({ ...contact, showContact: false }))).not.toHaveProperty(
      'contactName',
    )
    expect(EVENT_SUBMISSION_FIELDS).toContain('contactEmail')
  })

  it('writes the description as paragraphs of rich text', () => {
    const { description } = newListingPatch(inPerson({ description: 'First.\n\nSecond.' }))

    expect(description?.root.children).toHaveLength(2)
  })
})

const publishedEvent = (overrides: Partial<Event> = {}): Event => ({
  id: 507,
  title: 'Monday evening meditation',
  eventType: 'offline',
  languages: ['en'],
  inactive: false,
  address: {
    mapboxId: 'dXJuOm1ieGFkcjo5OTk',
    street: '1 High Street',
    room: 'Hall A',
    postCode: 'AB1 2CD',
    city: 'Oxford',
    country: 'GB',
    region: 'GB-ENG',
    latitude: 51.75,
    longitude: -1.25,
  },
  schedule: {
    firstDate: new Date('2024-01-08T19:00:00Z'),
    firstDate_tz: 'Europe/London',
    endTime: '20:00',
    recurrenceType: 'WEEKLY',
    interval: 2,
    weekdays: ['MO', 'WE'],
    upcomingDates: [new Date('2026-11-02T19:00:00Z')],
  },
  description: {
    root: {
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Bring a shawl.' }] }],
    },
  },
  images: [],
  contactPhone: '01865 000000',
  contactName: 'Sam',
  website: 'https://oxford.example',
  registrationMode: 'sahaj-atlas',
  region: { id: 9, slug: 'oxford', name: 'Oxford', level: 'city' },
  path: '/gb/oxford/507',
  ...overrides,
})

describe('a correction', () => {
  const event = publishedEvent()
  const baseDraft = eventToDraft(event)
  const correction = { eventId: event.id, baseDraft }

  it('sends nothing when nothing changed, however lossy the round trip', () => {
    // A two-weekly, two-day class does not fit the flow's choices. Untouched, it must not be
    // flattened into a weekly one-day class by the act of opening it.
    expect(buildEventSubmission(baseDraft, correction)).toEqual({
      event: 507,
      proposed: {},
      location: {},
    })
  })

  it('names the event and sends only the changed leaves', () => {
    const { event: target, proposed } = buildEventSubmission(
      { ...baseDraft, room: 'Hall B', contactName: 'Alex' },
      correction,
    )

    expect(target).toBe(507)
    expect(proposed).toEqual({ address: { room: 'Hall B' }, contactName: 'Alex' })
  })

  it('sends a cleared field as null, which is how a patch clears a value', () => {
    expect(buildEventSubmission({ ...baseDraft, contactPhone: '' }, correction).proposed).toEqual({
      contactPhone: null,
    })
  })

  it('moves only the start time, leaving the stored zone and repeat alone', () => {
    const { proposed } = buildEventSubmission({ ...baseDraft, startTime: '18:30' }, correction)

    expect(proposed).toEqual({ schedule: { firstDate: '2024-01-08T18:30:00.000Z' } })
  })

  it('clears the address leaves a newly picked place does not carry', () => {
    const picked = { ...featureToPlace(addressFeature), postCode: undefined, region: undefined }
    const { proposed } = buildEventSubmission({ ...baseDraft, address: picked }, correction)

    // SahajCloud merges the address group leaf by leaf, so an absent leaf would keep the old
    // venue's postcode and subdivision on the new one.
    expect(proposed.address).toMatchObject({ postCode: null, region: null })
  })

  it('re-places the class only when a new place is picked', () => {
    expect(buildEventSubmission({ ...baseDraft, room: 'x' }, correction).location).toEqual({})

    const moved = buildEventSubmission(
      { ...baseDraft, address: featureToPlace(addressFeature) },
      correction,
    )

    expect(moved.location.placeId).toBe('dXJuOm1ieHBsYzpBUVRC')
    expect(moved.proposed.address?.mapboxId).toBe('dXJuOm1ieGFkcjoxMjM0')
  })

  it('opens the published class as its draft', () => {
    expect(baseDraft).toMatchObject({
      eventType: 'offline',
      room: 'Hall A',
      firstDate: '2024-01-08',
      startTime: '19:00',
      repeats: 'weekly',
      timeZone: 'Europe/London',
      description: 'Bring a shawl.',
      contactPhone: '01865 000000',
      title: 'Monday evening meditation',
    })
  })

  it('reads a malformed stored zone as UTC, the way every other surface does', () => {
    const malformed = publishedEvent({
      schedule: { ...publishedEvent().schedule!, firstDate_tz: 'Not/AZone' as never },
    })

    expect(eventToDraft(malformed)).toMatchObject({
      timeZone: 'UTC',
      firstDate: '2024-01-08',
      startTime: '19:00',
    })
  })
})

describe('diffPatch', () => {
  it('compares groups leaf by leaf, and arrays whole', () => {
    expect(
      diffPatch(
        { languages: ['en'], address: { city: 'A', room: 'x' } },
        { languages: ['en', 'fr'], address: { city: 'A', room: 'x' } },
      ),
    ).toEqual({ languages: ['en', 'fr'] })
  })
})

describe('draftLocation', () => {
  it('reads the address in person and the city online', () => {
    expect(draftLocation(inPerson()).placeId).toBe('dXJuOm1ieHBsYzpBUVRC')
    expect(draftLocation(online()).placeId).toBe('dXJuOm1ieHBsYzpCcnU')
    expect(draftLocation(online({ city: null }))).toEqual({})
  })
})

describe('the live listing', () => {
  it('fills in from the draft, under the title it is given', () => {
    const preview = previewEvent(
      inPerson({ room: 'Hall 2', showContact: true, contactName: 'Ada' }),
      {
        path: '/add',
        title: 'Evening Meditation at 10 Downing Street',
      },
    )

    expect(preview.title).toBe('Evening Meditation at 10 Downing Street')
    expect(preview.address?.room).toBe('Hall 2')
    expect(preview.contactName).toBe('Ada')
    expect(preview.schedule?.recurrenceType).toBe('WEEKLY')
    expect(preview.path).toBe('/add')
  })

  it('reads its place back in full before a time is given, as it will publish', () => {
    const listing = previewEvent(inPerson({ startTime: '', venueName: 'Library' }), {
      path: '/add',
      title: '',
    })

    expect(hasApproximatePlace(listing)).toBe(true)
    expect(hasApproximatePlace(placeReadBack(listing))).toBe(false)
    expect(placeReadBack(placeReadBack(listing)).address?.venueName).toBe('Library')

    const timed = previewEvent(inPerson(), { path: '/add', title: '' })

    expect(placeReadBack(timed)).toBe(timed)
  })

  it('has no schedule until a date and time are entered', () => {
    expect(
      previewEvent(inPerson({ startTime: '' }), { path: '/add', title: '' }).schedule,
    ).toBeNull()
  })

  it('keeps the published description and sessions where the visitor changed neither', () => {
    const event = publishedEvent()
    const base = { event, draft: eventToDraft(event) }
    const preview = previewEvent(
      { ...base.draft, contactName: 'Alex' },
      { path: '/x', title: '', base },
    )

    expect(preview.description).toBe(event.description)
    expect(preview.schedule).toBe(event.schedule)
    expect(preview.contactName).toBe('Alex')
  })

  it('keeps the class placed while its town stays, and places it anew once it moves', () => {
    const ancestry = [{ id: 9, level: 'city' as const, name: 'Oxford' }]
    const event = publishedEvent({ ancestry })
    const base = { event, draft: eventToDraft(event) }
    const edited = (
      draft: Partial<ListingDraft>,
      address: Partial<NonNullable<ListingDraft['address']>> = {},
    ) => {
      const { region, ancestry } = previewEvent(
        { ...base.draft, ...draft, address: { ...base.draft.address!, ...address } },
        { path: '/x', title: '', base },
      )

      return { region, ancestry }
    }

    expect(edited({ room: 'Hall 2' }, { street: '2 High Street' })).toEqual({
      region: event.region,
      ancestry,
    })
    expect(edited({}, { city: 'Abingdon' })).toEqual({ region: null, ancestry: undefined })
    expect(edited({}, { country: 'IE' })).toEqual({ region: null, ancestry: undefined })
  })

  it('takes a memoized schedule as given, and builds the same one itself otherwise', () => {
    const draft = inPerson()
    const schedule = draftPreviewSchedule(draft)

    expect(previewEvent(draft, { path: '/add', title: '', schedule }).schedule).toBe(schedule)
    expect(previewEvent(draft, { path: '/add', title: '' }).schedule).toEqual(schedule)
  })

  it('projects the sessions a weekly class would have, from today on', () => {
    const now = DateTime.fromISO('2026-11-20T12:00:00Z')
    const sessions = previewSessions(inPerson(), now)

    expect(sessions[0].toISOString()).toBe('2026-11-24T19:00:00.000Z')
    expect(sessions).toHaveLength(8)
  })

  it('stops projecting at the end date', () => {
    const now = DateTime.fromISO('2026-11-01T12:00:00Z')

    expect(previewSessions(inPerson({ endsOn: true, endDate: '2026-11-17' }), now)).toHaveLength(3)
  })

  it('projects every day chosen, every so many weeks', () => {
    const now = DateTime.fromISO('2026-11-01T12:00:00Z')
    const days = previewSessions(inPerson({ weekdays: ['TU', 'TH'], interval: 2 }), now)
      .slice(0, 4)
      .map((date) => DateTime.fromJSDate(date).setZone('Europe/London').toISODate())

    expect(days).toEqual(['2026-11-03', '2026-11-05', '2026-11-17', '2026-11-19'])
  })

  it('projects a monthly class on its weekday, and on the last day of a short month', () => {
    const now = DateTime.fromISO('2026-11-01T12:00:00Z')
    const days = (overrides: Partial<ListingDraft>) =>
      previewSessions(inPerson({ repeats: 'monthly', ...overrides }), now)
        .slice(0, 3)
        .map((date) => DateTime.fromJSDate(date).setZone('Europe/London').toISODate())

    expect(days({ monthlyBy: 'weekday' })).toEqual(['2026-11-03', '2026-12-01', '2027-01-05'])
    expect(days({ firstDate: '2026-12-31', monthlyBy: 'date' })).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
    ])
  })
})

describe('nearestTimeZone', () => {
  const points = [
    { position: [-0.1, 51.5], timeZone: 'Europe/London' },
    { position: [4.35, 50.85], timeZone: 'Europe/Brussels' },
  ]

  it('lends the picked place the zone of the nearest listed class', () => {
    expect(nearestTimeZone({ latitude: 50.9, longitude: 4.4 }, points)).toBe('Europe/Brussels')
  })

  it('lends nothing where no class is near', () => {
    expect(nearestTimeZone({ latitude: 40.7, longitude: -74 }, points)).toBeUndefined()
    expect(nearestTimeZone(null, points)).toBeUndefined()
  })
})

describe('searchProximity', () => {
  it('starts the search at the centre of the region the flow opened over', () => {
    expect(searchProximity([-0.12, 51.5])).toEqual({ lng: -0.12, lat: 51.5 })
  })

  it('leaves the search unbiased with no region', () => {
    expect(searchProximity(null)).toBeUndefined()
    expect(searchProximity(undefined)).toBeUndefined()
  })
})

describe('openListing', () => {
  it('opens a correction on "What needs fixing?", prefilled, with the class as its base', () => {
    const event = publishedEvent()
    const opened = openListing({ event })

    expect(opened.step).toBe('fix')
    expect(opened.draft).toEqual(eventToDraft(event))
    expect(opened.base).toBe(opened.draft)
  })

  it('opens a new listing blank, on Where, in the visitor zone', () => {
    const opened = openListing({ timeZone: 'Europe/Paris', languages: ['fr'] })

    expect(opened).toEqual({ draft: emptyDraft('Europe/Paris', ['fr']), step: 'where' })
  })
})

describe('a correction to the schedule', () => {
  it('keeps every day and the interval a published class meets on', () => {
    const draft = eventToDraft(publishedEvent())

    expect(draft).toMatchObject({ repeats: 'weekly', weekdays: ['MO', 'WE'], interval: 2 })
  })

  it('sends a new start time alone, keeping "every two weeks on Monday and Wednesday"', () => {
    const base = eventToDraft(publishedEvent())
    const { proposed } = buildEventSubmission(
      { ...base, startTime: '18:30', endTime: '19:30' },
      { eventId: 507, baseDraft: base },
    )

    expect(proposed.schedule).not.toHaveProperty('weekdays')
    expect(proposed.schedule).not.toHaveProperty('interval')
    expect(proposed.schedule).toHaveProperty('firstDate')
  })

  it('moves a changed day within the week the class started in, and sends both', () => {
    const base = eventToDraft(publishedEvent())
    const weekdays = ['TH' as const]
    const firstDate = firstDateOnDays(base.firstDate, weekdays, {
      today: '2026-11-30',
      keepStart: true,
    })
    const { proposed } = buildEventSubmission(
      { ...base, weekdays, firstDate },
      { eventId: 507, baseDraft: base },
    )

    // Monday 8 Jan 2024 moves to Thursday 11 Jan, not to a Thursday this year.
    expect(firstDate).toBe('2024-01-11')
    expect(proposed.schedule).toMatchObject({ weekdays: ['TH'] })
  })

  it('reads a stored last date by its UTC day, so it shows on that day in every zone', () => {
    const draft = eventToDraft(
      publishedEvent({
        schedule: {
          ...publishedEvent().schedule!,
          firstDate_tz: 'America/Los_Angeles',
          endingType: 'until',
          untilDate: new Date('2026-11-30T12:00:00.000Z'),
        },
      }),
    )

    expect(draft).toMatchObject({ endsOn: true, endDate: '2026-11-30' })
  })

  it('opens a stored length on its tap, and any other end as a time', () => {
    const at = (endTime: string) =>
      eventToDraft(publishedEvent({ schedule: { ...publishedEvent().schedule!, endTime } }))

    // The fixture starts at 19:00 London time.
    expect(at('20:00').customEnd).toBe(false)
    expect(at('20:15').customEnd).toBe(true)
  })

  it('reads the building back, and drops it from nothing', () => {
    const event = publishedEvent({
      address: { ...publishedEvent().address!, venueName: 'Balham Library' },
    })

    expect(eventToDraft(event).venueName).toBe('Balham Library')
    expect(eventToDraft(publishedEvent()).venueName).toBe('')
  })
})

describe('the schedule helpers', () => {
  it('starts a new weekly class on its earliest day from this week, never before today', () => {
    // Wednesday 2 Dec 2026.
    const today = '2026-12-02'

    expect(firstDateOnDays('', ['TH'], { today })).toBe('2026-12-03')
    expect(firstDateOnDays('', ['MO'], { today })).toBe('2026-12-07')
    expect(firstDateOnDays('', ['MO', 'FR'], { today })).toBe('2026-12-04')
    // A first date set for a later week keeps that week.
    expect(firstDateOnDays('2026-12-15', ['TH'], { today })).toBe('2026-12-17')
  })

  it('sets an end a length after the start, wrapping past midnight', () => {
    expect(endAfter('19:00', 90)).toBe('20:30')
    expect(endAfter('23:30', 60)).toBe('00:30')
    expect(endAfter('', 60)).toBe('')
    expect(sessionMinutes('19:00', '20:30')).toBe(90)
    expect(sessionMinutes('23:30', '00:30')).toBe(60)
    expect(sessionMinutes('19:00', '')).toBeNull()
  })

  it('offers a monthly class its date, its week, and the last week only when it is one', () => {
    // 3 Nov 2026 is the first Tuesday; 24 Nov the last; 29 Nov a fifth Sunday.
    expect(monthlyOptions('2026-11-03')).toEqual(['date', 'weekday'])
    expect(monthlyOptions('2026-11-24')).toEqual(['date', 'weekday', 'last'])
    expect(monthlyOptions('2026-11-29')).toEqual(['date', 'last'])
    expect(monthlyOptions('')).toEqual(['date'])
    expect(resolvedMonthlyBy('2026-11-29', 'weekday')).toBe('last')
    expect(resolvedMonthlyBy('2026-11-03', 'last')).toBe('weekday')
  })
})

describe('a correction to the contact', () => {
  it('clears name, phone and the stored email when the contact is switched off', () => {
    const base = eventToDraft(publishedEvent({ contactName: 'Ada', contactPhone: '020' }))

    expect(base.showContact).toBe(true)

    const { proposed } = buildEventSubmission(
      { ...base, showContact: false },
      { eventId: 507, baseDraft: base },
    )

    expect(proposed).toMatchObject({ contactName: null, contactPhone: null, contactEmail: null })
  })

  it('keeps the stored email when the field is left blank', () => {
    const base = eventToDraft(publishedEvent({ contactName: 'Ada' }))
    const { proposed } = buildEventSubmission(
      { ...base, contactPhone: '020' },
      { eventId: 507, baseDraft: base },
    )

    expect(proposed).not.toHaveProperty('contactEmail')
  })
})

describe("a weekly class's first date", () => {
  it('is offered only on the days it meets, from today', () => {
    const dates = firstDateOptions(['TU', 'TH'], '2026-12-02')

    expect(dates.slice(0, 3)).toEqual(['2026-12-03', '2026-12-08', '2026-12-10'])
    expect(dates.every((date) => [2, 4].includes(DateTime.fromISO(date).weekday))).toBe(true)
    expect(dates).toHaveLength(24)
  })

  it('keeps a later date already chosen on one of those days', () => {
    expect(firstDateOptions(['TU'], '2026-12-02', '2027-06-01')).toContain('2027-06-01')
    expect(firstDateOptions(['TU'], '2026-12-02', '2027-06-02')).not.toContain('2027-06-02')
  })
})

describe('a one-off over several days', () => {
  const retreat = inPerson({
    repeats: 'once',
    weekdays: [],
    firstDate: '2027-01-08',
    endsOn: true,
    endDate: '2027-01-10',
  })

  it('is sent as a daily schedule to its last day, the same hours each day', () => {
    expect(newListingPatch(retreat).schedule).toMatchObject({
      recurrenceType: 'DAILY',
      interval: 1,
      endingType: 'until',
    })
    expect(newListingPatch({ ...retreat, endsOn: false }).schedule).not.toHaveProperty(
      'recurrenceType',
    )
  })

  it('previews one session a day, and opens back as a one-off with its last day', () => {
    expect(previewSessions(retreat, DateTime.fromISO('2027-01-01'))).toHaveLength(3)

    const event = publishedEvent({
      schedule: previewEvent(retreat, { path: '/x', title: '' }).schedule,
    })

    expect(eventToDraft(event)).toMatchObject({
      repeats: 'once',
      endsOn: true,
      endDate: '2027-01-10',
    })
  })
})

describe('a daily class opened for correction', () => {
  it('opens weekly on all seven days, so a touched schedule keeps every session', () => {
    const daily = publishedEvent({
      schedule: {
        ...publishedEvent().schedule!,
        recurrenceType: 'DAILY',
        interval: 1,
        weekdays: null,
      },
    })
    const draft = eventToDraft(daily)

    expect(draft).toMatchObject({ repeats: 'weekly', interval: 1 })
    expect(draft.weekdays).toHaveLength(7)
    expect(draftToPatch({ ...draft, startTime: '08:00' }).schedule?.weekdays).toHaveLength(7)
  })
})
