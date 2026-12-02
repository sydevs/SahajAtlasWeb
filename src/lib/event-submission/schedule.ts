import type { Weekday } from '@/types/event'
import type { MonthlyBy } from './draft'

import { DateTime } from 'luxon'

import { DATE, HHMM } from './shared'

import { WeekdaySchema } from '@/types/event'

/** How a host thinks about a schedule — "every Tuesday, for an hour" — read onto a draft's fields. */

/** The Events weekday code for an ISO weekday (1 = Monday … 7 = Sunday), and back. */
export const weekdayCode = (isoWeekday: number): Weekday => WeekdaySchema.options[isoWeekday - 1]

export const isoWeekday = (code: Weekday): number => WeekdaySchema.options.indexOf(code) + 1

/** Today, as an ISO date in `timeZone` — where "starting this week" counts from. */
export const todayIn = (timeZone: string, now: DateTime = DateTime.now()): string =>
  now.setZone(timeZone).toISODate() ?? now.toISODate() ?? ''

/** The Monday of the week an ISO date falls in. */
const weekStart = (iso: string): string => DateTime.fromISO(iso).startOf('week').toISODate() ?? iso

/**
 * The first date once a host picks the days a weekly class meets: the earliest of them in the
 * week of the first date there is. A new listing never starts before this week. A correction
 * (`keepStart`) keeps the week the class started in, however long ago — the visitor said the day
 * changed, not when the class began.
 */
export const firstDateOnDays = (
  firstDate: string,
  days: readonly Weekday[],
  { today, keepStart = false }: { today: string; keepStart?: boolean },
): string => {
  if (days.length === 0) return firstDate

  const dated = DATE.test(firstDate)
  const week = dated ? weekStart(firstDate) : weekStart(today)
  const from = (keepStart && dated) || week > weekStart(today) ? week : weekStart(today)
  const monday = DateTime.fromISO(from)
  const floor = keepStart && dated ? from : today
  const dates = days
    .map((day) => monday.plus({ days: isoWeekday(day) - 1 }))
    .map((date) => (date.toISODate()! < floor ? date.plus({ weeks: 1 }) : date))
    .map((date) => date.toISODate()!)
    .sort()

  return dates[0]
}

/**
 * The end time `minutes` after `start`, both `HH:MM` — past midnight it wraps to the next day,
 * which the schedule already reads as an overnight session. Empty while there is no start.
 */
export const endAfter = (start: string, minutes: number): string => {
  if (!HHMM.test(start)) return ''

  const [hours, mins] = start.split(':').map(Number)
  const total = (hours * 60 + mins + minutes) % (24 * 60)

  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** How long a session runs, in minutes, from two `HH:MM` times — null until both are set. */
export const sessionMinutes = (start: string, end: string): number | null => {
  if (!HHMM.test(start) || !HHMM.test(end)) return null

  const at = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

  return (at(end) - at(start) + 24 * 60) % (24 * 60)
}

/** The lengths a host picks with one tap, in minutes. */
export const SESSION_LENGTHS = [60, 90, 120] as const

export type WeekNumber = '1' | '2' | '3' | '4' | '-1'

/** Which week of its month a date's weekday falls in, as the Events schedule numbers it. */
export const monthWeekNumber = (date: DateTime): WeekNumber => {
  const week = Math.ceil(date.day / 7)

  // A fifth Tuesday is not a week most months have, so it can only mean the last one.
  return week > 4 ? '-1' : (String(week) as WeekNumber)
}

const isLastWeekday = (date: DateTime): boolean => date.plus({ days: 7 }).month !== date.month

/**
 * The ways a monthly class on `firstDate` can repeat: its date, its week ("the second Tuesday")
 * unless that is a fifth week, and "the last Tuesday" when it is the month's last.
 */
export const monthlyOptions = (firstDate: string): MonthlyBy[] => {
  const date = DATE.test(firstDate) ? DateTime.fromISO(firstDate) : null

  if (!date?.isValid) return ['date']

  return [
    'date',
    ...(monthWeekNumber(date) === '-1' ? [] : (['weekday'] as const)),
    ...(isLastWeekday(date) ? (['last'] as const) : []),
  ]
}

/** `by`, held to what `firstDate` can mean, since moving the date can take a choice away. */
export const resolvedMonthlyBy = (firstDate: string, by: MonthlyBy): MonthlyBy => {
  const options = monthlyOptions(firstDate)

  if (options.includes(by)) return by

  return by === 'date' ? 'date' : (options.find((option) => option !== 'date') ?? 'date')
}

/** The day of `month` a weekday rule falls on. */
export const ruleDay = (month: DateTime, isoDay: number, week: WeekNumber): number => {
  if (week === '-1') {
    const end = month.endOf('month')

    return end.day - ((end.weekday - isoDay + 7) % 7)
  }

  const first = month.startOf('month')

  return 1 + ((isoDay - first.weekday + 7) % 7) + 7 * (Number(week) - 1)
}

/**
 * An end date as SahajCloud stores one: noon UTC on that day, as Payload's own day picker writes
 * it, so the reviewer who accepts the change sees the same day on any clock within 12 hours of
 * UTC — and a course in the Americas ends on the day chosen, not the one before.
 */
export const untilInstant = (date: string): string => `${date}T12:00:00.000Z`

/** A stored end date, read back by its UTC day, as SahajCloud's `scheduleHooks.ts` reads it. */
export const untilDay = (untilDate: Date): string =>
  DateTime.fromJSDate(untilDate, { zone: 'utc' }).toISODate() ?? ''

/** How far ahead a weekly class's first date is offered, in weeks. */
export const FIRST_DATE_WEEKS = 12

/**
 * The first dates a weekly class can start on: each of its days, from today, for
 * `FIRST_DATE_WEEKS`, so no first date can fall on a day the class does not meet. A date already
 * chosen further out stays offered.
 */
export const firstDateOptions = (
  days: readonly Weekday[],
  today: string,
  current?: string,
): string[] => {
  const from = DateTime.fromISO(today)
  const on = new Set(days.map(isoWeekday))
  const dates = Array.from({ length: FIRST_DATE_WEEKS * 7 }, (_, i) => from.plus({ days: i }))
    .filter((date) => on.has(date.weekday))
    .map((date) => date.toISODate()!)

  if (current && DATE.test(current) && !dates.includes(current)) {
    const at = DateTime.fromISO(current)

    if (on.has(at.weekday) && current > today) dates.push(current)
  }

  return dates
}
