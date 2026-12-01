import type { EventSubmissionLocation } from '@/types'
import type { Weekday } from '@/types/event'
import type { PickedPlace } from './place'

/**
 * The add-a-class and correction flows (#147), as pure data: the draft a visitor fills in, the
 * Events patch it becomes, and the listing it previews as. No React and no copy here — the
 * steps and Check both read these, so the two cannot disagree about what is sent.
 *
 * This module is the draft itself: its steps, its fields, and what a filled one says about
 * where the class is and what it is called.
 */

/** The guided steps, in order: the place, the schedule, the details, and the check that sends. */
export const LISTING_STEPS = ['where', 'when', 'details', 'review'] as const

/**
 * A correction opens on `fix` ("What needs fixing?") instead, and a report that changes no field
 * — the class has stopped, nobody was there, something else — is written on `note`.
 */
export type ListingStep = (typeof LISTING_STEPS)[number] | 'fix' | 'note'

/** The parts of the listing a visitor can jump back to from Check. */
export type ListingSection = Exclude<(typeof LISTING_STEPS)[number], 'review'>

/** The answers to "What needs fixing?", in the order they are offered. */
export const FIX_INTENTS = ['when', 'where', 'details', 'nobody', 'stopped', 'other'] as const

export type FixIntent = (typeof FIX_INTENTS)[number]

/** A report no field holds: it reaches our admins as a note, and the listing stays as it is. */
export type ReportIntent = Extract<FixIntent, 'nobody' | 'stopped' | 'other'>

export const isReportIntent = (intent: FixIntent): intent is ReportIntent =>
  intent === 'nobody' || intent === 'stopped' || intent === 'other'

/** The step each answer opens: the fields that fix it, or the note for a report. */
export const fixStep = (intent: FixIntent): ListingStep =>
  isReportIntent(intent) ? 'note' : intent

export type ListingRepeats = 'once' | 'weekly' | 'monthly'

/**
 * How a monthly class falls: on the same date, on a weekday ("the second Tuesday"), or on the
 * month's last such weekday. Which weekday and which week are read off `firstDate`.
 */
export type MonthlyBy = 'date' | 'weekday' | 'last'

export type ListingDraft = {
  eventType: 'offline' | 'online'
  /** In person: the venue's address. */
  address: PickedPlace | null
  /** The building's own name, which an address search does not give. */
  venueName: string
  room: string
  /** Online: the join link, and the city the class is hosted from. */
  onlineUrl: string
  city: PickedPlace | null
  /** `YYYY-MM-DD`, in `timeZone`. */
  firstDate: string
  /** `HH:MM`, in `timeZone`. */
  startTime: string
  endTime: string
  /** The end time was typed, rather than set by a length ("1½ hours"). */
  customEnd: boolean
  repeats: ListingRepeats
  /** Weekly: the days it meets. A published class may meet on several. */
  weekdays: Weekday[]
  /** Every how many weeks or months. Only a correction carries anything but 1. */
  interval: number
  /** Only meaningful for a monthly class. */
  monthlyBy: MonthlyBy
  /** "It ends on a set date": a repeating class with a last date. */
  endsOn: boolean
  /** `YYYY-MM-DD`; only meaningful while `endsOn`. */
  endDate: string
  /** IANA zone the date and times are read in. */
  timeZone: string
  contactName: string
  contactPhone: string
  description: string
  title: string
  languages: string[]
  website: string
}

/** Who is sending the listing: their own address, and an optional note to our admins. */
export type ListingSender = { email: string; note: string }

/**
 * A correction's report, for the answers no field holds. Each part is kept across further
 * answers, so "Add another correction" adds to one report rather than replacing it.
 */
export type ListingReport = {
  /** "It has stopped running": the report itself, with the last class when it is known. */
  stopped: boolean
  /** `YYYY-MM-DD`, or blank for "I'm not sure". */
  lastClass: string
  stoppedNote: string
  /** "I went and nobody was there": the day, blank when not given. `null` when not reported. */
  nobodyOn: string | null
  nobodyNote: string
  /** "Something else", in the visitor's words. `null` when not reported. */
  other: string | null
}

export const EMPTY_REPORT: ListingReport = {
  stopped: false,
  lastClass: '',
  stoppedNote: '',
  nobodyOn: null,
  nobodyNote: '',
  other: null,
}

/** Whether a report carries anything for our admins. */
export const hasReport = (report: ListingReport): boolean =>
  report.stopped || report.nobodyOn !== null || report.other !== null

/** A blank listing. The zone is the visitor's own until a place names a better one. */
export const emptyDraft = (timeZone: string, languages: string[] = []): ListingDraft => ({
  eventType: 'offline',
  address: null,
  venueName: '',
  room: '',
  onlineUrl: '',
  city: null,
  firstDate: '',
  startTime: '',
  endTime: '',
  customEnd: false,
  repeats: 'weekly',
  weekdays: [],
  interval: 1,
  monthlyBy: 'date',
  endsOn: false,
  endDate: '',
  timeZone,
  contactName: '',
  contactPhone: '',
  description: '',
  title: '',
  languages,
  website: '',
})

/** The place a draft is anchored to, for the confirmation's city name and the timezone. */
export const draftPlace = (draft: ListingDraft): PickedPlace | null =>
  draft.eventType === 'online' ? draft.city : draft.address

/** Where the class sits, for `sendEventSubmission`'s `location`: the address, or an online class's city. */
export const draftLocation = (draft: ListingDraft): EventSubmissionLocation =>
  draftPlace(draft)?.location ?? {}

/**
 * The place SahajCloud's auto-title names: the building, else the street's first segment
 * (`addressPlaceName` in SahajCloud's `src/lib/eventTitle/compose.ts`). ⚠ Cross-repo copy: change
 * it with SahajCloud's.
 */
export const draftPlaceName = (draft: ListingDraft): string =>
  draft.venueName.trim() || draft.address?.street?.split(',')[0]?.trim() || ''

/**
 * Which `event.auto_title` template a start time gets (`titleSlotForLocalTime` in SahajCloud's
 * `src/lib/eventTitle/compose.ts`). ⚠ Cross-repo copy: change it with SahajCloud's.
 */
export const titleSlot = (startTime: string): 'morning' | 'afternoon' | 'evening' | 'default' => {
  const hour = Number(startTime.slice(0, 2))

  if (!startTime || !Number.isInteger(hour)) return 'default'
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'

  return hour >= 17 && hour < 22 ? 'evening' : 'default'
}
