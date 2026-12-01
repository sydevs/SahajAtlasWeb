import type { ListingDraft, ListingReport, ListingSection, ListingStep } from './draft'

import z from 'zod'

import { DATE, HHMM } from './shared'

import { isWebUrl } from '@/lib/url'

/** What a step refuses to move on from, and which step a submit would be refused at. */

export type ListingField =
  | 'address'
  | 'city'
  | 'onlineUrl'
  | 'room'
  | 'weekdays'
  | 'firstDate'
  | 'startTime'
  | 'endTime'
  | 'endDate'
  | 'languages'
  | 'website'
  | 'contactName'
  | 'contactPhone'
  | 'contactEmail'
  | 'details'

export type ListingErrors = Partial<Record<ListingField, true>>

// The server re-checks the submitter's own address.
const EMAIL = z.string().trim().email()

export const isEmail = (value: string): boolean => EMAIL.safeParse(value).success

/** What a host tends to put in a room or a name that the listing already says elsewhere. */
export type TextIssue = 'link' | 'time' | 'free'

const TEXT_ISSUES: [TextIssue, RegExp][] = [
  ['link', /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|org|net|uk|co|io|info)\b/i],
  // "7pm", "7.30 pm", "19:30". A bare number is a floor or a room ("Room 7"), never a time.
  ['time', /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b|\b\d{1,2}[:.]\d{2}\b/i],
  // English only: every class is free, so the word says nothing in any language.
  ['free', /\bfree\b/i],
]

/** The details in `value` that belong elsewhere on the listing. */
export const textIssues = (value: string): TextIssue[] =>
  TEXT_ISSUES.filter(([, pattern]) => pattern.test(value)).map(([issue]) => issue)

/**
 * What stops a step from moving on. A field a form shows without "(optional)" is refused blank
 * here, and an optional one may be left blank but not filled wrongly.
 *
 * `base` is the published class a correction opened as. The widget never reads a class's join
 * link, so correcting a class that is already online leaves the link blank and keeps the stored
 * one; only a class becoming online must supply it.
 */
export const stepErrors = (
  step: ListingStep,
  draft: ListingDraft,
  base?: ListingDraft | null,
): ListingErrors => {
  const errors: ListingErrors = {}

  if (step === 'where') {
    const linkKept = base?.eventType === 'online' && !draft.onlineUrl.trim()

    if (draft.eventType === 'offline' && !draft.address) errors.address = true
    // The room names a floor or a door; a time, a link or "free" belongs elsewhere, and the
    // listing would show it twice.
    if (draft.eventType === 'offline' && textIssues(draft.room).length > 0) errors.room = true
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
    if (draft.customEnd && !HHMM.test(draft.endTime)) errors.endTime = true

    const ending = draft.repeats !== 'once' && draft.endsOn

    if (ending && (!DATE.test(draft.endDate) || draft.endDate < draft.firstDate)) {
      errors.endDate = true
    }
  }

  if (step === 'details') {
    // A class is held in some language, and an empty list could never be sent as a correction.
    if (draft.languages.length === 0) errors.languages = true
    // Refused here rather than dropped by the patch, where it would silently clear a stored one.
    if (draft.website.trim() && !isWebUrl(draft.website)) errors.website = true
    // A contact on the listing is someone to ask for: a name and a number to call them on.
    if (draft.showContact && !draft.contactName.trim()) errors.contactName = true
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
  base?: ListingDraft | null,
): ListingSection | null =>
  (['where', 'when', 'details'] as const).find(
    (step) =>
      (!base || stepChanged(step, draft, base)) &&
      Object.keys(stepErrors(step, draft, base)).length > 0,
  ) ?? null
