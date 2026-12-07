import type { EventSchedule, GeoFeature } from '@/types'
import type { Position } from 'geojson'

import { DateTime } from 'luxon'

import { untilDay } from './schedule'

import { distanceKm } from '@/lib/geo'
import {
  DEFAULT_DURATION,
  isInactive,
  isOnline,
  isoWeekday,
  scheduleOccursOn,
  scheduleStart,
  scheduleTimeZone,
  withEndTime,
} from '@/lib/shape'

/**
 * Close enough to be the same venue: an address pick lands on a door, a listed class on wherever
 * its host pinned it, often the next number along.
 */
export const SAME_PLACE_KM = 0.15

type Session = { start: DateTime; end: DateTime }

const sessionAt = (start: DateTime, schedule: EventSchedule): Session => ({
  start,
  end: withEndTime(start, schedule.endTime) ?? start.plus(DEFAULT_DURATION),
})

/**
 * How many weeks apart a class's pattern repeats: 1 for every week (or every day), 2 for
 * fortnightly, and so on. `null` for a pattern that is not weekly — monthly, one-off, every few
 * days — which is compared by its listed dates instead.
 */
const weekStep = (schedule: EventSchedule): number | null => {
  const interval = Math.max(1, schedule.interval ?? 1)

  if (schedule.recurrenceType === 'WEEKLY') return interval
  if (schedule.recurrenceType === 'DAILY' && interval === 1) return 1

  return null
}

/**
 * A weekly class's session on each weekday it DECLARES, in the week of its next session (a
 * week it meets), or the listed dates for any other class. Never the window of dates the feed
 * happens to carry: a centre meeting Monday, Wednesday and Friday would otherwise be compared on
 * whichever two the next few dates held.
 */
const firstSessions = (schedule: EventSchedule): Session[] => {
  const zone = scheduleTimeZone(schedule)
  const listed = (schedule.upcomingDates ?? []).map((date) =>
    DateTime.fromJSDate(date).setZone(zone),
  )
  const next = listed[0]
  const weekdays = schedule.recurrenceType === 'WEEKLY' ? (schedule.weekdays ?? []) : []
  const starts =
    next && weekdays.length > 0
      ? weekdays.map((day) => next.plus({ days: isoWeekday(day) - next.weekday }))
      : listed

  return starts.map((start) => sessionAt(start, schedule))
}

/**
 * The day a course's last session falls on: its until date, or the day its count runs out.
 * `null` for a class with no end.
 *
 * shortcut: the geojson feed carries no `untilDate` (`FEED_SELECT`), so a listed course with one
 * reads as never-ending and only the new listing's own end is honoured; select it there if a
 * listed course is ever seen matching a class that starts after it finished.
 */
const lastDay = (schedule: EventSchedule): DateTime | null => {
  if (schedule.endingType === 'until' && schedule.untilDate) {
    return DateTime.fromISO(untilDay(schedule.untilDate), { zone: scheduleTimeZone(schedule) })
  }

  if (schedule.endingType !== 'count' || !schedule.count) return null

  const first = scheduleStart(schedule).startOf('day')
  // A week per session is past any weekly or daily count, so a pattern that never lands (bad
  // data) stops there rather than looping.
  const stop = first.plus({ weeks: schedule.count * Math.max(1, schedule.interval ?? 1) })
  let held = 0
  let day = first

  for (; day < stop; day = day.plus({ days: 1 })) {
    if (scheduleOccursOn(day, schedule) && ++held === schedule.count) break
  }

  return day
}

/** Every session from `sessions` on, every `step` weeks up to `to`, within the class's run. */
const repeated = (
  sessions: Session[],
  step: number,
  schedule: EventSchedule,
  to: DateTime,
): Session[] => {
  const first = scheduleStart(schedule).startOf('day')
  const last = lastDay(schedule)
  const inRun = ({ start }: Session) =>
    start.startOf('day') >= first && (last === null || start.startOf('day') <= last)

  return sessions.flatMap((session) => {
    const all: Session[] = []

    for (let at = session.start; at <= to; at = at.plus({ weeks: step })) {
      all.push(sessionAt(at, schedule))
    }

    return all.filter(inRun)
  })
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/**
 * Whether two schedules meet at the same time. Two weekly classes clash when they share a
 * weekday and overlapping hours, in a week both meet: one that meets every week always does, so
 * a class starting next month still clashes. Two fortnightly classes on alternate weeks never
 * meet, and nor does a course that ends before the other class starts. Any other pair — a
 * monthly or one-off class — clashes only on a listed date both actually meet.
 */
export const schedulesOverlap = (a: EventSchedule, b: EventSchedule): boolean => {
  let ours = firstSessions(a)
  let theirs = firstSessions(b)
  const stepA = weekStep(a)
  const stepB = weekStep(b)

  if (stepA !== null && stepB !== null && ours.length > 0 && theirs.length > 0) {
    // Once every first session has passed, the weeks holding both classes repeat every
    // lcm(stepA, stepB) weeks, so a window one cycle long (and a week more, for a session running
    // past Sunday midnight) holds every clash there is.
    const latest = [...ours, ...theirs].reduce(
      (max, { start }) => (start > max ? start : max),
      ours[0].start,
    )
    const to = latest.plus({ weeks: (stepA / gcd(stepA, stepB)) * stepB + 1 })

    ours = repeated(ours, stepA, a, to)
    theirs = repeated(theirs, stepB, b, to)
  }

  return ours.some((x) => theirs.some((y) => x.start < y.end && y.start < x.end))
}

/**
 * The listed classes a new in-person listing may duplicate: at about the same place, AND meeting
 * at the same time. Place alone is not enough — many countries run a meditation centre at one
 * address with a class on several days, Paris has one every day of the week at the same door, and
 * none of those is a duplicate of another (Devindra, 2026-11-12).
 *
 * @param place - where the new class meets; `null` for an online class, which has no place
 * @param schedule - the new class's schedule with its sessions (`draftPreviewSchedule`)
 */
export const possibleDuplicates = (
  place: { latitude?: number; longitude?: number } | null,
  schedule: EventSchedule | null,
  features: readonly GeoFeature[],
): GeoFeature[] => {
  if (place?.latitude == null || place.longitude == null || !schedule) return []

  const here: Position = [place.longitude, place.latitude]

  return features.filter(
    ({ properties, geometry }) =>
      geometry !== null &&
      !isOnline(properties) &&
      !isInactive(properties) &&
      properties.schedule != null &&
      distanceKm(geometry.coordinates, here) <= SAME_PLACE_KM &&
      schedulesOverlap(schedule, properties.schedule),
  )
}
