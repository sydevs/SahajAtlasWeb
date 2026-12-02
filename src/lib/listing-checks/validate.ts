import type { TextField, TextVerdict } from './detect'
import type {
  ListingDraft,
  ListingReport,
  ListingSection,
  ListingStep,
} from '@/lib/event-submission'

import { DateTime } from 'luxon'
import z from 'zod'

import { isJoinLink } from './detect'

import { sessionMinutes } from '@/lib/event-submission'
import { DATE, HHMM } from '@/lib/event-submission/shared'
import { isWebUrl } from '@/lib/url'

/** What a step refuses to move on from, and which step a submit would be refused at. */

export type ListingField =
  | 'address'
  | 'city'
  | 'onlineUrl'
  | 'venueName'
  | 'room'
  | 'weekdays'
  | 'firstDate'
  | 'startTime'
  | 'endTime'
  | 'endDate'
  | 'languages'
  | 'website'
  | 'joinLink'
  | 'title'
  | 'contactName'
  | 'contactPhone'
  | 'contactEmail'
  | 'details'
  | 'description'

export type ListingErrors = Partial<Record<ListingField, true>>

// The server re-checks the submitter's own address.
const EMAIL = z.string().trim().email()

export const isEmail = (value: string): boolean => EMAIL.safeParse(value).success

/**
 * What stops a step from moving on. A field a form shows without "(optional)" is refused blank
 * here, and an optional one may be left blank but not filled wrongly.
 *
 * `base` is the published class a correction opened as. The widget never reads a class's join
 * link, so correcting a class that is already online leaves the link blank and keeps the stored
 * one; only a class becoming online must supply it.
 *
 * A free-text field holding what belongs elsewhere stops the step on its verdict's errors; its
 * warnings never do.
 */
export const stepErrors = (
  step: ListingStep,
  draft: ListingDraft,
  base: ListingDraft | null | undefined,
  verdict: (field: TextField) => TextVerdict,
): ListingErrors => {
  const blocks = (field: TextField) => verdict(field).errors.length > 0

  const errors: ListingErrors = {}

  if (step === 'where') {
    const linkKept = base?.eventType === 'online' && !draft.onlineUrl.trim()

    if (draft.eventType === 'offline' && !draft.address) errors.address = true
    if (draft.eventType === 'offline' && blocks('venueName')) errors.venueName = true
    if (draft.eventType === 'offline' && blocks('room')) errors.room = true
    if (draft.eventType === 'online' && !linkKept && !isWebUrl(draft.onlineUrl)) {
      errors.onlineUrl = true
    }
    // An online class needs a city too: it is what places the listing in a region.
    if (draft.eventType === 'online' && !draft.city) errors.city = true
  }

  if (step === 'when') {
    if (draft.repeats === 'weekly' && draft.weekdays.length === 0) errors.weekdays = true
    // An end TIME before the start is an overnight session, so it is not checked.
    if (!DATE.test(draft.firstDate)) errors.firstDate = true
    if (!HHMM.test(draft.startTime)) errors.startTime = true
    // The length is optional, but an end time asked for is not.
    // Asked only once there is a start to measure from (TimeStep).
    if (draft.customEnd && HHMM.test(draft.startTime) && !HHMM.test(draft.endTime)) {
      errors.endTime = true
    }

    // A repeating class may end the day it starts; a one-off over several days ends after it.
    const tooEarly =
      draft.repeats === 'once' ? draft.endDate <= draft.firstDate : draft.endDate < draft.firstDate

    if (draft.endsOn && (!DATE.test(draft.endDate) || tooEarly)) errors.endDate = true
  }

  if (step === 'details') {
    // A class is held in some language, and an empty list could never be sent as a correction.
    if (draft.languages.length === 0) errors.languages = true
    // Refused here rather than dropped by the patch, where it would silently clear a stored one.
    if (draft.website.trim() && !isWebUrl(draft.website)) errors.website = true
    // The website is public, and the join link is not.
    else if (isJoinLink(draft.website, draft)) errors.joinLink = true
    if (blocks('title')) errors.title = true
    if (blocks('description')) errors.description = true
    // A contact on the listing is someone to ask for: a name and a number to call them on.
    if (draft.showContact && (!draft.contactName.trim() || blocks('contactName'))) {
      errors.contactName = true
    }
    if (draft.showContact && !draft.contactPhone.trim()) errors.contactPhone = true
    if (draft.showContact && draft.contactEmail.trim() && !isEmail(draft.contactEmail)) {
      errors.contactEmail = true
    }
  }

  return errors
}

/** "Something else" is the one report that is nothing without its words. */
export const reportErrors = (report: ListingReport): ListingErrors =>
  report.other !== null && !report.other.trim() ? { details: true } : {}

/** The draft fields each step fills in, so a correction can tell which steps it touched. */
const STEP_FIELDS: Record<ListingSection, (keyof ListingDraft)[]> = {
  where: ['eventType', 'address', 'venueName', 'room', 'onlineUrl', 'city'],
  when: [
    'firstDate',
    'startTime',
    'endTime',
    'repeats',
    'weekdays',
    'interval',
    'monthlyBy',
    'endsOn',
    'endDate',
    'timeZone',
  ],
  details: [
    'languages',
    'showContact',
    'contactName',
    'contactPhone',
    'contactEmail',
    'description',
    'title',
    'website',
  ],
}

/** Whether `draft` differs from `base` in any field `step` fills in. */
export const stepChanged = (
  step: ListingSection,
  draft: ListingDraft,
  base: ListingDraft,
): boolean =>
  STEP_FIELDS[step].some((field) => JSON.stringify(draft[field]) !== JSON.stringify(base[field]))

/**
 * The first step a submit would be refused at, so the form can send the visitor there. A
 * correction answers only for what it touches: a class with no schedule can still have its phone
 * number fixed.
 */
export const firstInvalidStep = (
  draft: ListingDraft,
  verdict: (field: TextField, draft: ListingDraft) => TextVerdict,
  base?: ListingDraft | null,
): ListingSection | null =>
  (['where', 'when', 'details'] as const).find(
    (step) =>
      (!base || stepChanged(step, draft, base)) &&
      Object.keys(stepErrors(step, draft, base, (field) => verdict(field, draft))).length > 0,
  ) ?? null

/** A schedule that is allowed but rarely meant. Each only warns. */
export type ScheduleWarnings = { firstDate?: 'past' | 'far'; length?: 'long' | 'none' }

/** How far ahead a first date reads as meant, in days. */
const FAR_DAYS = 365
/** A session longer than this, in minutes, reads as a slip. A retreat day can be meant. */
const LONG_MINUTES = 4 * 60

/**
 * What in a schedule is allowed but rarely meant: a new class starting in the past or more than a
 * year ahead, and a session that ends when it starts or runs past four hours, except a day of a
 * one-off over several days. A correction's first
 * date is the class's real one, however long ago, so only a new listing's is checked.
 */
export const scheduleWarnings = (
  draft: Pick<
    ListingDraft,
    'firstDate' | 'startTime' | 'endTime' | 'customEnd' | 'repeats' | 'endsOn'
  >,
  { today, isNew }: { today: string; isNew: boolean },
): ScheduleWarnings => {
  const warnings: ScheduleWarnings = {}
  const minutes = sessionMinutes(draft.startTime, draft.endTime)

  if (isNew && DATE.test(draft.firstDate)) {
    if (draft.firstDate < today) warnings.firstDate = 'past'
    else if (
      DateTime.fromISO(draft.firstDate).diff(DateTime.fromISO(today), 'days').days > FAR_DAYS
    ) {
      warnings.firstDate = 'far'
    }
  }
  if (draft.customEnd && minutes === 0) warnings.length = 'none'
  // A day of a retreat over several days is long by design.
  else if (
    minutes !== null &&
    minutes > LONG_MINUTES &&
    !(draft.repeats === 'once' && draft.endsOn)
  ) {
    warnings.length = 'long'
  }

  return warnings
}
