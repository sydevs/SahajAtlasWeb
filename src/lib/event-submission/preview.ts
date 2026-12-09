import type { Event, EventSchedule, LexicalDocument, ProposedEventPatch } from '@/types'
import type { ListingDraft } from './draft'
import type { DraftSchedule, ScheduleFields } from './patch'

import { DateTime } from 'luxon'

import { draftSchedule, draftStart, draftToPatch } from './patch'
import { same } from './shared'

import { isDate, scheduleOccursOn } from '@/lib/shape'

/** The listing a draft previews as, in the shape `EventDetails` renders. */

/** How many sessions the preview projects, enough for the next-session line to resolve. */
const PREVIEW_SESSIONS = 8

/** A draft's wire schedule read back as the `EventSchedule` every reader of a class takes. */
const scheduleFrom = (patch: DraftSchedule | undefined): EventSchedule | null =>
  patch?.firstDate
    ? {
        ...patch,
        firstDate: new Date(patch.firstDate),
        untilDate: patch.untilDate ? new Date(patch.untilDate) : null,
        upcomingDates: [],
      }
    : null

/**
 * The sessions a draft schedule would produce, from today on — SahajCloud computes the real ones.
 */
export const previewSessions = (draft: ScheduleFields, now: DateTime = DateTime.now()): Date[] => {
  const start = draftStart(draft)

  if (!start) return []
  if (draft.repeats === 'once' && !draft.endsOn) return [start.toJSDate()]

  // The rule is read through the same predicate the iCalendar export walks, off the schedule the
  // patch would send, so a previewed session and a downloaded one cannot disagree.
  const rule = scheduleFrom(draftSchedule(draft))

  if (!rule) return []

  const until =
    draft.endsOn && isDate(draft.endDate)
      ? DateTime.fromISO(draft.endDate, { zone: draft.timeZone }).endOf('day')
      : null
  const today = now.startOf('day')
  // From today, at the first session's time of day: the predicate measures each day from the
  // first, so the days before today, which a class running for years has plenty of, need no walk.
  const skipped = Math.max(0, Math.floor(today.diff(start.startOf('day'), 'days').days))
  const from = start.plus({ days: skipped })
  // Two years of days is enough for any rule to land `PREVIEW_SESSIONS` times, and bounds a rule
  // that never would.
  const limit = from.plus({ years: 2 })
  const sessions: Date[] = []

  for (let at = from; sessions.length < PREVIEW_SESSIONS && at < limit; at = at.plus({ days: 1 })) {
    if (until && at > until) break
    if (at >= today && scheduleOccursOn(at, rule)) sessions.push(at.toJSDate())
  }

  return sessions
}

const previewSchedule = (
  draft: ScheduleFields,
  patch: DraftSchedule | undefined,
): EventSchedule | null => {
  const schedule = scheduleFrom(patch)

  return schedule && { ...schedule, upcomingDates: previewSessions(draft) }
}

/** The schedule a draft previews with, sessions included — for a caller that memoizes it. */
export const draftPreviewSchedule = (fields: ScheduleFields): EventSchedule | null =>
  previewSchedule(fields, draftSchedule(fields))

/** The published class a correction previews over, and the patch its own draft builds. */
export type PreviewBase = { event: Event; draft: ListingDraft; patch?: ProposedEventPatch }

/**
 * The listing as the draft describes it, in the shape `EventDetails` renders.
 *
 * For a correction the published class is the base, and only the sections the visitor changed
 * are replaced — so an untouched description keeps its formatting and an untouched schedule its
 * real sessions, exactly as Accept would leave them.
 *
 * `schedule` and `base.patch` take a caller's memoized copies of the two costly parts.
 */
export const previewEvent = (
  draft: ListingDraft,
  {
    path,
    title,
    base,
    schedule,
  }: {
    path: string
    /** What it is called: the visitor's own name, or the auto-title SahajCloud will give it. */
    title: string
    base?: PreviewBase
    schedule?: EventSchedule | null
  },
): Event => {
  const patch = draftToPatch(draft)
  const online = draft.eventType === 'online'
  const fresh: Event = {
    id: 0,
    title,
    eventType: draft.eventType,
    languages: draft.languages,
    inactive: false,
    address:
      !online && draft.address
        ? { ...patch.address, mapboxId: draft.address.mapboxId ?? null }
        : null,
    schedule: schedule === undefined ? previewSchedule(draft, patch.schedule) : schedule,
    description: patch.description as LexicalDocument | null,
    images: [],
    contactName: patch.contactName,
    contactPhone: patch.contactPhone,
    website: patch.website,
    registrationMode: 'sahaj-atlas',
    externalRegistrationUrl: null,
    registrationLimit: null,
    registrationsFull: false,
    registrationQuestions: null,
    offersMailingList: null,
    region: draft.city?.city ? { id: 0, slug: '', name: draft.city.city, level: 'city' } : null,
    verificationStage: null,
    webPath: null,
    webUrl: null,
    path,
  }

  if (!base) return fresh

  const before = base.patch ?? draftToPatch(base.draft)
  const untouched = (key: keyof ProposedEventPatch) => same(before[key], patch[key])
  // The class's region and the regions above it, which name its town, state and country, hold only
  // while its town does: one moved to another town, or hosted from another city, is placed anew,
  // as a new listing is. An online class's town is `draft.city`; an in-person one's, its address's.
  const samePlace =
    untouched('eventType') &&
    same(draft.city, base.draft.city) &&
    same(before.address?.city, patch.address?.city) &&
    same(before.address?.country, patch.address?.country)

  return {
    ...base.event,
    title: fresh.title || base.event.title,
    eventType: fresh.eventType,
    languages: fresh.languages,
    contactName: fresh.contactName,
    contactPhone: fresh.contactPhone,
    website: fresh.website,
    address: untouched('address') ? base.event.address : fresh.address,
    schedule: untouched('schedule') ? base.event.schedule : fresh.schedule,
    description: untouched('description') ? base.event.description : fresh.description,
    region: samePlace ? base.event.region : fresh.region,
    ancestry: samePlace ? base.event.ancestry : undefined,
    path,
  }
}

/**
 * The listing its Place step reads back: with no time given yet, the display rules would take a
 * listing with no schedule for one that meets only on request (`isInactive`) and name only its
 * town, hiding the street, building and room just picked. A stand-in first session today lets
 * the place read as it will publish; the Place step reads nothing else of the schedule.
 */
export const placeReadBack = (listing: Event, now: Date = new Date()): Event =>
  listing.schedule ? listing : { ...listing, schedule: { firstDate: now } }
