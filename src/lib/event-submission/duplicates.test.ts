import type { EventSchedule, GeoFeature } from '@/types'

import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'

import { possibleDuplicates, schedulesOverlap } from './duplicates'

const ZONE = 'Europe/London'

/**
 * The next Wednesday evening. Every fixture is built from it, so each one's sessions are ahead of
 * whenever this runs — a listed class with none left is not a possible duplicate, so a fixed date
 * would stop being one on the day it passed. The wall clock is set in the zone, so the hour holds
 * across a DST change too.
 */
const WEDNESDAY = (() => {
  const now = DateTime.now().setZone(ZONE)
  const wednesday = now.startOf('week').plus({ days: 2 }).set({ hour: 18 })

  return wednesday > now ? wednesday : wednesday.plus({ weeks: 1 })
})()

const at = (day: DateTime) => day.toJSDate()

/** An end date as SahajCloud stores one: noon UTC on that day (`untilDay` reads its UTC day). */
const until = (day: DateTime) => new Date(`${day.toISODate()}T12:00:00.000Z`)

/** A weekly Wednesday evening class, with the one session the rule needs to place its week. */
const schedule = (over: Partial<EventSchedule> = {}): EventSchedule => ({
  firstDate: at(WEDNESDAY),
  firstDate_tz: ZONE,
  endTime: '19:30',
  recurrenceType: 'WEEKLY',
  interval: 1,
  weekdays: ['WE'],
  upcomingDates: [at(WEDNESDAY)],
  ...over,
})

/** The weekly class, moved to a day and a week of its own. */
const weeklyOn = (day: EventSchedule['weekdays'], first: DateTime, interval = 1) =>
  schedule({ weekdays: day, firstDate: at(first), upcomingDates: [at(first)], interval })

describe('two classes meet at the same time', () => {
  it('when both are weekly on the same evening, whichever week each was read in', () => {
    expect(schedulesOverlap(weeklyOn(['WE'], WEDNESDAY), weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 6 })))).toBe(true) // prettier-ignore
  })

  it('when their hours only overlap in part', () => {
    const early = schedule({
      firstDate: at(WEDNESDAY.set({ hour: 17 })),
      upcomingDates: [at(WEDNESDAY.set({ hour: 17 }))],
      endTime: '18:30',
    })

    expect(schedulesOverlap(early, weeklyOn(['WE'], WEDNESDAY))).toBe(true)
  })

  it('but not on different weekdays, however close the hour', () => {
    expect(schedulesOverlap(weeklyOn(['WE'], WEDNESDAY), weeklyOn(['TH'], WEDNESDAY.plus({ days: 1 })))).toBe(false) // prettier-ignore
  })

  it('but not when their hours do not meet on the same evening', () => {
    const morning = schedule({
      firstDate: at(WEDNESDAY.set({ hour: 9 })),
      upcomingDates: [at(WEDNESDAY.set({ hour: 9 }))],
      endTime: '10:30',
    })

    expect(schedulesOverlap(morning, weeklyOn(['WE'], WEDNESDAY))).toBe(false)
  })

  // The feed carries only the next few sessions, so the weekdays a class declares are what say
  // which days it meets on.
  it('on a day the listed class declares but its next sessions do not reach', () => {
    const centre = schedule({
      weekdays: ['MO', 'WE', 'FR'],
      firstDate: at(WEDNESDAY.minus({ days: 2 })),
      upcomingDates: [at(WEDNESDAY)],
    })

    expect(schedulesOverlap(weeklyOn(['FR'], WEDNESDAY.plus({ days: 2 })), centre)).toBe(true)
  })
})

describe('a fortnightly class', () => {
  it('meets a weekly one, which is there every week', () => {
    expect(schedulesOverlap(weeklyOn(['WE'], WEDNESDAY, 2), weeklyOn(['WE'], WEDNESDAY))).toBe(true)
  })

  it('never meets another fortnightly one on the alternate week', () => {
    const ours = weeklyOn(['WE'], WEDNESDAY, 2)
    const theirs = weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 1 }), 2)

    expect(schedulesOverlap(ours, theirs)).toBe(false)
  })

  it('meets another fortnightly one on the same week', () => {
    const ours = weeklyOn(['WE'], WEDNESDAY, 2)
    const theirs = weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 2 }), 2)

    expect(schedulesOverlap(ours, theirs)).toBe(true)
  })
})

describe('a class running past midnight', () => {
  const sunday = WEDNESDAY.plus({ days: 4 }).set({ hour: 23 })
  const overnight = schedule({
    weekdays: ['SU'],
    firstDate: at(sunday),
    upcomingDates: [at(sunday)],
    endTime: '00:30',
  })

  it('meets one starting on the Monday it runs into', () => {
    const monday = sunday.plus({ days: 1 }).set({ hour: 0, minute: 15 })

    expect(schedulesOverlap(overnight, weeklyOn(['MO'], monday))).toBe(true)
  })

  it('and not one starting after it has ended', () => {
    const monday = sunday.plus({ days: 1 }).set({ hour: 9 })

    expect(schedulesOverlap(overnight, weeklyOn(['MO'], monday))).toBe(false)
  })
})

describe('a course that has ended', () => {
  it('does not meet a class starting after its last day', () => {
    const course = schedule({
      endingType: 'until',
      untilDate: until(WEDNESDAY.plus({ weeks: 2 })),
    })
    const later = weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 4 }))

    expect(schedulesOverlap(course, later)).toBe(false)
  })

  it('still meets one running while it does', () => {
    const course = schedule({
      endingType: 'until',
      untilDate: until(WEDNESDAY.plus({ weeks: 8 })),
    })

    expect(schedulesOverlap(course, weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 4 })))).toBe(true)
  })

  // Its last week is partial, so the week it shares with the other class is not a week it meets
  // in. Only the day check inside that week can tell the two apart.
  it('does not meet a class starting later in the week it ends', () => {
    const monday = WEDNESDAY.minus({ days: 2 })
    const course = schedule({
      weekdays: ['MO', 'WE'],
      firstDate: at(monday),
      upcomingDates: [at(monday)],
      endingType: 'until',
      untilDate: until(monday.plus({ weeks: 2 })),
    })

    expect(schedulesOverlap(course, weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 2 })))).toBe(false)
  })

  it('counts its sessions where it ends on a number of them, not a date', () => {
    const course = schedule({ endingType: 'count', count: 2 })
    const later = weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 4 }))

    expect(schedulesOverlap(course, later)).toBe(false)
    expect(schedulesOverlap(course, weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 1 })))).toBe(true)
  })
})

describe('a pattern that is not weekly is read by the dates it meets on', () => {
  const monthly = (first: DateTime) =>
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
    expect(schedulesOverlap(monthly(WEDNESDAY), monthly(WEDNESDAY.plus({ weeks: 4 })))).toBe(false)
  })

  it('matches a one-off on a date the weekly class meets', () => {
    const once = schedule({ recurrenceType: null, weekdays: null, interval: null })

    expect(schedulesOverlap(once, weeklyOn(['WE'], WEDNESDAY))).toBe(true)
  })

  it('and not a one-off on a date it does not', () => {
    const once = schedule({ recurrenceType: null, weekdays: null, interval: null })

    expect(schedulesOverlap(once, weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 1 })))).toBe(false)
  })

  // A one-off running over several days is `DAILY` with an interval; only every-day is a weekly
  // pattern, so anything else falls through to the dates.
  it('reads a class meeting every few days by its dates', () => {
    const everyThirdDay = schedule({ recurrenceType: 'DAILY', interval: 3, weekdays: null })

    expect(schedulesOverlap(everyThirdDay, weeklyOn(['WE'], WEDNESDAY))).toBe(true)
    expect(schedulesOverlap(everyThirdDay, weeklyOn(['WE'], WEDNESDAY.plus({ weeks: 1 })))).toBe(false) // prettier-ignore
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
    const other = feature({ schedule: weeklyOn(['TH'], WEDNESDAY.plus({ days: 1 })) })

    expect(possibleDuplicates(HERE, ours, [other])).toEqual([])
  })

  it('leaves out an online class, which meets nowhere', () => {
    expect(possibleDuplicates(HERE, ours, [feature({ eventType: 'online' })])).toEqual([])
  })

  it('leaves out an inactive listing', () => {
    expect(possibleDuplicates(HERE, ours, [feature({ inactive: true })])).toEqual([])
  })

  it('leaves out a class with no session left to clash with', () => {
    const finished = feature({
      schedule: schedule({ upcomingDates: [], weekdays: null, recurrenceType: null }),
    })

    expect(possibleDuplicates(HERE, ours, [finished])).toEqual([])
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
