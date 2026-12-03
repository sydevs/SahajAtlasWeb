import type { Event, EventSchedule } from '@/types'
import type { ListingDraft, ListingRepeats, ListingStep, MonthlyBy } from './draft'

import { emptyDraft } from './draft'
import { placeFromAddress } from './place'
import { SESSION_LENGTHS, sessionMinutes, untilDay, weekdayCode } from './schedule'

import { lexicalToText, scheduleStart, scheduleTimeZone } from '@/lib/shape'
import { WeekdaySchema } from '@/types/event'

/** A published class, read back as a draft — where a correction starts, and its diff's base. */

const REPEATS: Record<NonNullable<EventSchedule['recurrenceType']>, ListingRepeats> = {
  // The flow offers no daily class, so one opens as weekly on all seven days: the same sessions,
  // whichever part of the schedule a correction then touches. A daily schedule with a last day
  // is a one-off over several days, and opens as one.
  DAILY: 'weekly',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
}

const monthlyBy = (schedule: EventSchedule): MonthlyBy => {
  if (schedule.monthlyMode !== 'weekday') return 'date'

  return schedule.weekNumber === '-1' ? 'last' : 'weekday'
}

/** A published class, opened for correction. */
export const eventToDraft = (event: Event): ListingDraft => {
  const schedule = event.schedule
  const timeZone = schedule ? scheduleTimeZone(schedule) : 'UTC'
  const start = schedule ? scheduleStart(schedule) : null
  const until = schedule?.endingType === 'until' && schedule.untilDate ? schedule.untilDate : null
  const regionName = event.region?.name ?? undefined
  const repeats =
    !schedule?.recurrenceType || (schedule.recurrenceType === 'DAILY' && until)
      ? 'once'
      : REPEATS[schedule.recurrenceType]
  const startTime = start?.toFormat('HH:mm') ?? ''
  const endTime = schedule?.endTime ?? ''
  const minutes = sessionMinutes(startTime, endTime)

  return {
    eventType: event.eventType,
    address:
      event.eventType === 'offline' && event.address ? placeFromAddress(event.address) : null,
    venueName: event.address?.venueName ?? '',
    room: event.address?.room ?? '',
    onlineUrl: '',
    city:
      event.eventType === 'online' && regionName
        ? { label: regionName, city: regionName, location: {} }
        : null,
    firstDate: start?.toISODate() ?? '',
    startTime,
    endTime,
    // A length one tap can set opens on that tap; any other end shows as a time.
    customEnd: Boolean(endTime) && !SESSION_LENGTHS.some((length) => length === minutes),
    repeats,
    weekdays:
      repeats === 'weekly'
        ? schedule?.recurrenceType === 'DAILY'
          ? [...WeekdaySchema.options]
          : schedule?.weekdays?.length
            ? schedule.weekdays
            : start
              ? [weekdayCode(start.weekday)]
              : []
        : [],
    interval: schedule?.recurrenceType === 'DAILY' ? 1 : Math.max(1, schedule?.interval ?? 1),
    monthlyBy: schedule ? monthlyBy(schedule) : 'date',
    endsOn: until !== null,
    endDate: until ? untilDay(until) : '',
    timeZone,
    showContact: Boolean(event.contactName || event.contactPhone),
    contactName: event.contactName ?? '',
    contactPhone: event.contactPhone ?? '',
    // The widget never reads a class's contact address, so a correction starts it blank.
    contactEmail: '',
    description: lexicalToText(event.description),
    title: event.title,
    languages: event.languages,
    website: event.website ?? '',
  }
}

export type OpenedListing = { draft: ListingDraft; base?: ListingDraft; step: ListingStep }

/**
 * Where a flow opens. A new listing starts blank on Place, held in the language the visitor is
 * reading. A correction opens on "What needs fixing?", prefilled from the published class, which
 * is also the base its diff is taken from.
 */
export const openListing = (
  opening: { event: Event } | { timeZone: string; languages: string[] },
): OpenedListing => {
  if ('event' in opening) {
    const draft = eventToDraft(opening.event)

    return { draft, base: draft, step: 'fix' }
  }

  return { draft: emptyDraft(opening.timeZone, opening.languages), step: 'where' }
}
