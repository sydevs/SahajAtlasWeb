import type { EventSchedule, GeoFeature } from '@/types'

import { describe, expect, it } from 'vitest'

import { possibleDuplicates, schedulesOverlap } from './duplicates'

// Wednesday, in London's winter, where the IANA zone and UTC agree — so a date written here as
// UTC is the same wall clock the rule reads it on.
const WEDNESDAY = '2026-01-07T18:00:00.000Z'

const at = (iso: string) => new Date(iso)

/** A weekly Wednesday evening class, with the one session the rule needs to place its week. */
const schedule = (over: Partial<EventSchedule> = {}): EventSchedule => ({
  firstDate: at(WEDNESDAY),
  firstDate_tz: 'Europe/London',
  endTime: '19:30',
  recurrenceType: 'WEEKLY',
  interval: 1,
  weekdays: ['WE'],
  upcomingDates: [at(WEDNESDAY)],
  ...over,
})

/** The weekly class, moved to a day and a week of its own. */
const weeklyOn = (day: EventSchedule['weekdays'], first: string, interval = 1) =>
  schedule({ weekdays: day, firstDate: at(first), upcomingDates: [at(first)], interval })

describe('two classes meet at the same time', () => {
  it('when both are weekly on the same evening, whichever week each was read in', () => {
    expect(schedulesOverlap(weeklyOn(['WE'], WEDNESDAY), weeklyOn(['WE'], '2026-02-18T18:00:00.000Z'))).toBe(true) // prettier-ignore
  })

  it('when their hours only overlap in part', () => {
    const early = schedule({ firstDate: at('2026-01-07T17:00:00.000Z'), upcomingDates: [at('2026-01-07T17:00:00.000Z')], endTime: '18:30' }) // prettier-ignore

    expect(schedulesOverlap(early, weeklyOn(['WE'], WEDNESDAY))).toBe(true)
  })

  it('but not on different weekdays, however close the hour', () => {
    expect(schedulesOverlap(weeklyOn(['WE'], WEDNESDAY), weeklyOn(['TH'], '2026-01-08T18:00:00.000Z'))).toBe(false) // prettier-ignore
  })

  it('but not when their hours do not meet on the same evening', () => {
    const morning = schedule({ firstDate: at('2026-01-07T09:00:00.000Z'), upcomingDates: [at('2026-01-07T09:00:00.000Z')], endTime: '10:30' }) // prettier-ignore

    expect(schedulesOverlap(morning, weeklyOn(['WE'], WEDNESDAY))).toBe(false)
  })
})

describe('a fortnightly class', () => {
  it('meets a weekly one, which is there every week', () => {
    expect(schedulesOverlap(weeklyOn(['WE'], WEDNESDAY, 2), weeklyOn(['WE'], WEDNESDAY))).toBe(true)
  })

  it('never meets another fortnightly one on the alternate week', () => {
    const ours = weeklyOn(['WE'], WEDNESDAY, 2)
    const theirs = weeklyOn(['WE'], '2026-01-14T18:00:00.000Z', 2)

    expect(schedulesOverlap(ours, theirs)).toBe(false)
  })

  it('meets another fortnightly one on the same week', () => {
    const ours = weeklyOn(['WE'], WEDNESDAY, 2)
    const theirs = weeklyOn(['WE'], '2026-01-21T18:00:00.000Z', 2)

    expect(schedulesOverlap(ours, theirs)).toBe(true)
  })
})

describe('a course that has ended', () => {
  it('does not meet a class starting after its last day', () => {
    const course = schedule({
      endingType: 'until',
      untilDate: at('2026-01-21T12:00:00.000Z'),
    })
    const later = weeklyOn(['WE'], '2026-02-04T18:00:00.000Z')

    expect(schedulesOverlap(course, later)).toBe(false)
  })

  it('still meets one running while it does', () => {
    const course = schedule({ endingType: 'until', untilDate: at('2026-03-04T12:00:00.000Z') })

    expect(schedulesOverlap(course, weeklyOn(['WE'], '2026-02-04T18:00:00.000Z'))).toBe(true)
  })

  // Its last week is partial, so the week it shares with the other class is not a week it meets
  // in. Only the day check inside that week can tell the two apart.
  it('does not meet a class starting later in the week it ends', () => {
    const course = schedule({
      weekdays: ['MO', 'WE'],
      firstDate: at('2026-01-05T18:00:00.000Z'),
      upcomingDates: [at('2026-01-05T18:00:00.000Z'), at('2026-01-07T18:00:00.000Z')],
      endingType: 'until',
      untilDate: at('2026-01-19T12:00:00.000Z'),
    })

    expect(schedulesOverlap(course, weeklyOn(['WE'], '2026-01-21T18:00:00.000Z'))).toBe(false)
  })
})

describe('a pattern that is not weekly is read by the dates it meets on', () => {
  const monthly = (first: string) =>
    schedule({
      recurrenceType: 'MONTHLY',
      monthlyMode: 'weekday',
      weekNumber: '1',
      weekdayOfMonth: 'WE',
      weekdays: null,
      firstDate: at(first),
      upcomingDates: [at(first)],
    })

  it('matches a monthly class on a date it shares', () => {
    expect(schedulesOverlap(monthly(WEDNESDAY), monthly(WEDNESDAY))).toBe(true)
  })

  it('and not one whose dates fall elsewhere', () => {
    expect(schedulesOverlap(monthly(WEDNESDAY), monthly('2026-02-04T18:00:00.000Z'))).toBe(false)
  })

  it('matches a one-off on a date the weekly class meets', () => {
    const once = schedule({ recurrenceType: null, weekdays: null, interval: null })

    expect(schedulesOverlap(once, weeklyOn(['WE'], WEDNESDAY))).toBe(true)
  })

  it('and not a one-off on a date it does not', () => {
    const once = schedule({ recurrenceType: null, weekdays: null, interval: null })

    expect(schedulesOverlap(once, weeklyOn(['WE'], '2026-01-14T18:00:00.000Z'))).toBe(false)
  })
})

// 0.001° of latitude is about 111 m, so one step is inside the 150 m radius and two are outside.
const HERE = { latitude: 52.2053, longitude: 0.1218 }

const feature = (
  over: Partial<GeoFeature['properties']> = {},
  lat = HERE.latitude,
): GeoFeature => ({
  type: 'Feature',
  id: 101,
  geometry: { type: 'Point', coordinates: [HERE.longitude, lat] },
  properties: {
    id: 101,
    eventType: 'offline',
    languages: ['en'],
    schedule: schedule(),
    region: { id: 8100, slug: 'cambridge', name: 'Cambridge', level: 'city' },
    webPath: '/gb/cambridge/101',
    ...over,
  },
})

describe('the listed classes a new one may duplicate', () => {
  const ours = schedule()

  it('names a class at the same place meeting at the same time', () => {
    expect(possibleDuplicates(HERE, ours, [feature()]).map((f) => f.properties.id)).toEqual([101])
  })

  it('still names one a few doors down', () => {
    expect(possibleDuplicates(HERE, ours, [feature({}, HERE.latitude + 0.001)])).toHaveLength(1)
  })

  it('leaves out one further away than the same venue', () => {
    expect(possibleDuplicates(HERE, ours, [feature({}, HERE.latitude + 0.002)])).toEqual([])
  })

  it('leaves out a class meeting on another day', () => {
    const other = feature({ schedule: weeklyOn(['TH'], '2026-01-08T18:00:00.000Z') })

    expect(possibleDuplicates(HERE, ours, [other])).toEqual([])
  })

  it('leaves out an online class, which meets nowhere', () => {
    expect(possibleDuplicates(HERE, ours, [feature({ eventType: 'online' })])).toEqual([])
  })

  it('leaves out an inactive listing', () => {
    expect(possibleDuplicates(HERE, ours, [feature({ inactive: true })])).toEqual([])
  })

  it('leaves out a listing with no schedule to compare', () => {
    expect(possibleDuplicates(HERE, ours, [feature({ schedule: null })])).toEqual([])
  })

  it('finds none for an online class, which has no place', () => {
    expect(possibleDuplicates(null, ours, [feature()])).toEqual([])
  })

  it('finds none before the draft has a schedule', () => {
    expect(possibleDuplicates(HERE, null, [feature()])).toEqual([])
  })

  it('finds none for a place the geocoder gave no coordinates', () => {
    expect(possibleDuplicates({}, ours, [feature()])).toEqual([])
  })
})
