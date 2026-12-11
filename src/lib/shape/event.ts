import type {
  EventAddress,
  EventSchedule,
  EventType,
  RegistrationQuestionName,
  RegistrationQuestions,
  TranslationSummary,
  Weekday,
} from '@/types'

import { DateTime, IANAZone } from 'luxon'

import { REGISTRATION_QUESTION_NAMES, UNVERIFIED_STAGE, WeekdaySchema } from '@/types'
import { viewerTimeZone } from '@/lib/time'

/**
 * Derivations shared by the event components, so the raw SahajCloud field shapes
 * (eventType / schedule) are interpreted in exactly one place. This operates on a
 * minimal structural type, so it works for both `EventSlim` and the full `Event`.
 */
type EventLike = { eventType: EventType; schedule?: EventSchedule | null }

/** What `resolveEventDisplay` reads. Feed events lack `contactPhone`/`website`.
 *  The actions and helpers that depend on them simply stay off for them. */
export type DisplayEventLike = EventLike & {
  inactive?: boolean | null
  contactPhone?: string | null
  website?: string | null
  /** CMS capacity flag (SahajCloud#601). Absent/null reads as not-full. */
  registrationsFull?: boolean | null
  /** Read only to decide whether the place is real enough to give directions to. */
  address?: VagueAddress | null
}

/** All `hasVagueAddress` reads, so a feed event and a full document both satisfy it. */
type VagueAddress = Pick<EventAddress, 'street' | 'city'>

export const isOnline = (event: EventLike): boolean => event.eventType === 'online'

/**
 * Text with its accents and case folded off and its ends trimmed, so "ces" finds "Čeština" and a
 * street compares against its town as `localeCompare` does at `sensitivity: 'base'`, in a form a
 * prefix strip can slice.
 */
export const foldAccents = (text?: string | null) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

// What hosts type when they have no address yet. These are matched whole, after the city name is
// removed, so a real street that merely contains one of these words ("Av. Centro 12") stays exact.
// Folded on the way in, so one entry covers every accented spelling of it.
const NO_PLACE_STREETS = new Set(
  [
    '',
    'none',
    'n/a',
    'tba',
    'tbc',
    'tbd',
    'to be announced',
    'to be confirmed',
    'wird noch angekündigt',
    'a definir',
    'a confirmar',
    'por definir',
    'zentrum',
    'innenstadt',
    'stadtmitte',
    'centro',
    'centre',
    'centre-ville',
    'center',
    'city centre',
    'city center',
    'cbd',
    'downtown',
  ].map(foldAccents),
)

/**
 * Whether an in-person class's street names no real place (#15).
 *
 * SahajCloud has no such field, and a street is required, so a host with no venue types the town
 * again or "to be announced", and the stored point is the town's centre — once, a supermarket.
 * This reads the street conservatively: a placeholder, the town's own name, or a "city centre"
 * word, and nothing else. A lone "-" is not on the list: the one listing that has it is a park
 * whose point is the park. ⚠ The word list is load-bearing until the next Atlas sync, which applies
 * SahajCloud's rewrite of each placeholder street to the town's own name (`seeds/atlas/dedupe.ts`,
 * caught by the town-repeat rule in any language). Until then, each entry guards a live listing.
 */
export const hasVagueAddress = (address?: VagueAddress | null): boolean => {
  if (!address) return false

  const city = foldAccents(address.city)
  const street = foldAccents(address.street)
  const afterCity = city && street.startsWith(city) ? street.slice(city.length) : street

  return NO_PLACE_STREETS.has(afterCity.replace(/^[\s,]+/, ''))
}

/**
 * Which of the three shapes a listing is, from the schedule's own discriminators. `resolveEventDisplay`
 * and `hasApproximatePlace` both read it, so neither can disagree about what a class is.
 */
const eventKind = (schedule?: EventSchedule | null): EventKind =>
  !schedule?.recurrenceType ? 'oneoff' : schedule.endingType ? 'course' : 'class'

/**
 * A schedule's sessions in the event's zone: SahajCloud's `upcomingDates`, which arrive with
 * exclusions applied, or the first session alone while it has not finished and no list came.
 */
const sessionsOf = (schedule: EventSchedule, now: DateTime): DateTime[] => {
  const eventTz = scheduleTimeZone(schedule)
  const listed = schedule.upcomingDates ?? []

  if (listed.length) return listed.map((date) => DateTime.fromJSDate(date).setZone(eventTz))

  const next = nextSessionOf(schedule, now)

  return next ? [next] : []
}

/**
 * The first of `sessionsOf` not yet over: today's counts until its end time passes. Converted one
 * date at a time up to it, since `isInactive` asks this of every class a calendar draws.
 */
const nextSessionOf = (schedule: EventSchedule, now: DateTime): DateTime | null => {
  const listed = schedule.upcomingDates ?? []
  const live = (start: DateTime) => occurrenceEnd(start, schedule.endTime) > now

  if (!listed.length) {
    const first = scheduleStart(schedule)

    return live(first) ? first : null
  }

  const eventTz = scheduleTimeZone(schedule)

  for (const date of listed) {
    const start = DateTime.fromJSDate(date).setZone(eventTz)

    if (live(start)) return start
  }

  return null
}

/**
 * An inactive listing has no session to name, so it reads "Contact host for timings" and carries
 * no type: SahajCloud's `inactive` flag, no schedule, or a class with no session left. (A one-off
 * or course with none left has ended instead.) The status, the map's area and the type tag all
 * read this one verdict.
 */
export const isInactive = (
  event: EventLike & { inactive?: boolean | null },
  now: DateTime = DateTime.now(),
): boolean => {
  const { schedule } = event

  if (event.inactive || !schedule) return true

  return eventKind(schedule) === 'class' && !nextSessionOf(schedule, now)
}

/**
 * Whether an in-person listing's stored point stands for its town rather than a door, so the map
 * draws an area and nothing offers directions to it: an inactive listing, or one whose street
 * names no place (`hasVagueAddress`).
 */
export const hasApproximatePlace = (
  event: EventLike & {
    inactive?: boolean | null
    address?: VagueAddress | null
  },
  now: DateTime = DateTime.now(),
): boolean => !isOnline(event) && (isInactive(event, now) || hasVagueAddress(event.address))

/**
 * Published with nobody vouching for it — the one stage that means that. The reminder
 * rungs are all managed, and `finished` is published only so old links still resolve, so
 * the match is exact: an absent or unrecognised value is never badged or ranked down.
 */
export const isUnverified = (event: { verificationStage?: string | null }): boolean =>
  event.verificationStage === UNVERIFIED_STAGE

type Translated = { translation?: TranslationSummary | null }

/**
 * Whether the class is held in the language it was read in. Only a summary saying so marks it
 * not offered: an event read without one (a live-preview proposal) is taken as offered.
 */
export const isOfferedInReadLanguage = (event: Translated): boolean =>
  event.translation?.offered !== false

/** The language a piece of the class's copy is in, for its `lang` attribute. */
export const copyLanguage = (event: Translated, path: string): string | undefined =>
  event.translation?.languages[path] ?? undefined

/**
 * The registration questions enabled on an event (each `true` boolean maps to one
 * field), in `REGISTRATION_QUESTION_NAMES` order. These are the CMS names, so the
 * form registers `questions.<name>` field paths and labels them from
 * `events:questions.<name>`.
 *
 * This lives here, instead of inside RegistrationView, because it is the second
 * half of the #191 seam. The schema parse drops a question the CMS renamed, and
 * this filter is what turns that into an empty form. A spec that re-implements the
 * filter cannot see either half break, so the view calls this function, and so
 * does the test.
 */
export const enabledQuestions = (event: {
  registrationQuestions?: RegistrationQuestions | null
}): RegistrationQuestionName[] => {
  const questions = event.registrationQuestions

  if (!questions) return []

  return REGISTRATION_QUESTION_NAMES.filter((name) => questions[name])
}

/** The next upcoming occurrence (SahajCloud precomputes `upcomingDates`), if any. */
export const nextOccurrence = (event: EventLike): Date | undefined =>
  event.schedule?.upcomingDates?.[0]

/**
 * Comparator ordering events by soonest next occurrence, undated last. This
 * sequences the online roll-up, since placeless events have no map order to
 * inherit. Two undated events compare equal. This guards against an unguarded
 * subtraction returning `Infinity - Infinity = NaN`, which is an invalid
 * `Array.sort` result.
 */
export const byNextOccurrence = (a: EventLike, b: EventLike): number => {
  const ta = nextOccurrence(a)?.getTime() ?? Infinity
  const tb = nextOccurrence(b)?.getTime() ?? Infinity

  return ta === tb ? 0 : ta - tb
}

/**
 * Whether an event's next occurrence is "starting soon": within the next hour
 * for online events, or within the next week for in-person ones. The relevance
 * sort weights on it.
 */
export function isSoon(nextDate: DateTime, online: boolean) {
  const unit = online ? 'hours' : 'weeks'
  const diff = nextDate.diffNow([unit]).get(unit)

  return 0 < diff && diff < 1
}

/**
 * Comparator ordering events by ascending distance from the search point,
 * placeless/online events (no `distance`) last: the "Closest" list sort. This
 * guards against an unguarded subtraction returning `Infinity - Infinity = NaN`
 * (an invalid `Array.sort` result), so two placeless events compare equal.
 */
export const byDistance = (a: { distance?: number }, b: { distance?: number }): number => {
  const da = a.distance ?? Infinity
  const db = b.distance ?? Infinity

  return da === db ? 0 : da - db
}

/**
 * The timezone to display an event's times in. This is the viewer's local zone
 * for online events, and otherwise the event's own zone, with UTC as a last
 * resort.
 */
export const eventTimeZone = (event: EventLike): string =>
  isOnline(event) ? viewerTimeZone() : event.schedule ? scheduleTimeZone(event.schedule) : 'UTC'

// ── Schedule time primitives (shared with the occurrence expansion in shape/calendar.ts) ──

// `IANAZone.create` caches one zone per name, and with it the validity check, where
// `IANAZone.isValidZone` builds an `Intl.DateTimeFormat` on every call: measured at 41µs against
// 0.06µs, several times per class in a calendar (#645).
const isValidZone = (zone: string): boolean => IANAZone.create(zone).isValid

/** The schedule's own IANA zone. This is validated, so a malformed CMS value
 *  degrades to UTC, instead of yielding invalid DateTimes. */
export const scheduleTimeZone = (schedule: EventSchedule): string =>
  schedule.firstDate_tz && isValidZone(schedule.firstDate_tz) ? schedule.firstDate_tz : 'UTC'

/** Whether the schedule names a zone of its own, rather than leaning on the UTC
 *  `scheduleTimeZone` falls back to. A label that names the venue's clock must stay silent
 *  here: that UTC is our placeholder for missing data, not a clock anyone keeps. */
export const scheduleNamesZone = (schedule: EventSchedule | null | undefined): boolean =>
  Boolean(schedule?.firstDate_tz && isValidZone(schedule.firstDate_tz))

/** The series' first session as an instant in the schedule's own zone. */
export const scheduleStart = (schedule: EventSchedule): DateTime =>
  DateTime.fromJSDate(schedule.firstDate).setZone(scheduleTimeZone(schedule))

/**
 * The Events weekday code for a Luxon/ISO weekday (1 = Monday … 7 = Sunday), and back. Derived
 * from the enum's own order, so the mapping cannot drift from the codes the wire carries.
 */
export const weekdayCode = (isoWeekday: number): Weekday => WeekdaySchema.options[isoWeekday - 1]

export const isoWeekday = (code: Weekday): number => WeekdaySchema.options.indexOf(code) + 1

/**
 * Whether the schedule's rule lands on `day`, read in the schedule's own zone: a per-day
 * predicate, not a recurrence engine. A day before the first session never lands.
 *
 * Two surfaces walk days through this — the iCalendar export's EXDATE expansion, and the
 * add-a-class flow's preview of the sessions a draft would produce — and a rule the two read
 * differently would show a visitor sessions their download does not hold.
 *
 * A monthly day-of-month rule falls on a shorter month's last day: the 31st meets on 30 June.
 * ⚠ The `RRULE` the export writes beside this says otherwise — RFC 5545's `BYMONTHDAY=31` simply
 * does not occur in a 30-day month — so for such a class the clamp shows a session the downloaded
 * file does not hold. The clamp is the flow's own reading, kept because it is what a visitor was
 * shown; which of the two SahajCloud agrees with is not settled here.
 */
export const scheduleOccursOn = (day: DateTime, schedule: EventSchedule): boolean => {
  const type = schedule.recurrenceType

  if (!type) return false

  const first = scheduleStart(schedule)

  if (day.startOf('day') < first.startOf('day')) return false

  const interval = schedule.interval ?? 1

  if (type === 'DAILY') {
    return Math.round(day.startOf('day').diff(first.startOf('day'), 'days').days) % interval === 0
  }

  if (type === 'WEEKLY') {
    const weekdays = schedule.weekdays?.length ? schedule.weekdays.map(isoWeekday) : [first.weekday]

    if (!weekdays.includes(day.weekday)) return false

    const weeks = Math.round(day.startOf('week').diff(first.startOf('week'), 'weeks').weeks)

    return weeks % interval === 0
  }

  // MONTHLY
  const months = (day.year - first.year) * 12 + (day.month - first.month)

  if (months % interval !== 0) return false

  if (schedule.monthlyMode === 'weekday' && schedule.weekNumber && schedule.weekdayOfMonth) {
    if (day.weekday !== isoWeekday(schedule.weekdayOfMonth)) return false
    if (schedule.weekNumber === '-1') return day.plus({ weeks: 1 }).month !== day.month

    return Math.ceil(day.day / 7) === Number(schedule.weekNumber)
  }

  const monthDay = schedule.monthDay ?? first.day

  return day.day === Math.min(monthDay, day.daysInMonth ?? 31)
}

/** `start` moved to the "HH:MM" `endTime`, or null when unset or malformed. This
 *  is the one place the endTime wire format is parsed. An end strictly before
 *  the start wall-clock rolls to the next day (a 23:00–00:30 session ends
 *  tomorrow). An end equal to the start stays same-day (a zero-length
 *  occurrence, not a 24h one), so bad data can never produce an end before its
 *  start. */
export const withEndTime = (
  start: DateTime,
  endTime: string | null | undefined,
): DateTime | null => {
  const [hour, minute] = (endTime ?? '').split(':').map(Number)

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null

  const end = start.set({ hour, minute })

  return end >= start ? end : end.plus({ days: 1 })
}

/**
 * How long an occurrence runs when the CMS records no usable `endTime`: a
 * fallback so every occurrence has a non-zero span.
 *
 * This lives here, beside the one parser of the wire format, because two
 * surfaces need it and they must not disagree. The calendar grid needs a
 * visible block to lay out. The iCalendar export is the other: a zero-length
 * VEVENT is RFC-legal but draws as a hairline, and the provider URLs have no
 * way to express it at all. It also matches the fallback in SahajCloud's own
 * ICS builder, so a downloaded file and a confirmation-email attachment agree.
 */
export const DEFAULT_DURATION = { hours: 1 }

// ── Shared display resolver (issue #52) ─────────────────────────────────────────
//
// Every event surface (panel, list card, form/share headers, calendar grid,
// JSON-LD) derives its type/status/register-state from this resolver, so no two
// surfaces can disagree about the same event. The status table in issue #52 is
// the contract. `event.test.ts` asserts every row of it.

/** Derived from the structured schedule fields, never host-set. */
export type EventKind = 'oneoff' | 'class' | 'course'

export type EventStatus =
  | 'today' // next occurrence is today (display zone) or live right now
  | 'upcoming' // first occurrence still in the future
  | 'running' // recurring class, series underway (no chip)
  | 'started' // course past its first session, run not finished
  | 'ended' // one-off/course fully over (reachable via direct links only)
  | 'inactive' // `isInactive`: the flag, no schedule, or a class with no session left

export type RegistrationState = 'open' | 'closed' | 'hidden'

export type EventActionId = 'directions' | 'website' | 'contact' | 'share'

export type EventDisplay = {
  online: boolean
  kind: EventKind
  status: EventStatus
  /** At capacity: the CMS's denormalized `registrationsFull` (SahajCloud#601).
   *  A missing flag reads as not-full, so an un-recomputed row degrades to the
   *  open state, instead of hiding a joinable event. */
  full: boolean
  /** Next not-yet-finished occurrence, in the display zone (event tz for physical
   *  events, viewer tz for online). Null in terminal states. */
  next: DateTime | null
  /** End of that occurrence (same-day `endTime`), display zone. */
  nextEnd: DateTime | null
  /** Online only: the same occurrence in the event's own timezone (origin time). */
  origin: DateTime | null
  /** The series' first session, display zone (drives "Starts"/"Started" labels). */
  firstSession: DateTime | null
  /** Course total sessions — only meaningful when `endingType` is 'count'. */
  sessions: number | null
  registration: RegistrationState
  /** One occurrence per distinct display-zone weekday of the upcoming dates —
   *  weekday labels derive from these instants, never from the raw pattern. */
  weekdayInstants: DateTime[]
  /** Secondary actions for this state, in display order. */
  actions: EventActionId[]
  /** Terminal/full states offer "See nearby events" back into live inventory. */
  showNearby: boolean
}

export type ResolveDisplayOptions = {
  /** Viewer IANA zone; defaults to the runtime zone. */
  viewerTz?: string
  /** "Now" for status resolution; defaults to the wall clock. */
  now?: Date | DateTime
}

const toDateTime = (value: Date | DateTime): DateTime =>
  value instanceof DateTime ? value : DateTime.fromJSDate(value)

/** End of an occurrence that starts at `start` (event-zone): the same-day
 *  `endTime` when set, and end-of-day otherwise. This way a session never
 *  flips to "over" mid-way, just because it has no stored end time. */
const occurrenceEnd = (start: DateTime, endTime: string | null | undefined): DateTime =>
  withEndTime(start, endTime) ?? start.endOf('day')

const terminalDisplay = (
  base: Pick<EventDisplay, 'online' | 'kind' | 'full'>,
  status: 'ended' | 'inactive',
  hasContact: boolean,
  hasWebsite: boolean,
): EventDisplay => ({
  ...base,
  status,
  next: null,
  nextEnd: null,
  origin: null,
  firstSession: null,
  sessions: null,
  registration: 'hidden',
  weekdayInstants: [],
  // Ended: nothing to act on. "See nearby events" is the only affordance.
  // Inactive: contact leads (emphasized), plus the host's site, then share. There
  // are no directions, because an inactive venue has no precise location to route
  // to (its where fact shows only the municipality).
  actions:
    status === 'ended'
      ? []
      : [
          ...(hasContact ? (['contact'] as const) : []),
          ...(hasWebsite ? (['website'] as const) : []),
          'share',
        ],
  showNearby: status === 'ended',
})

/**
 * The single source of truth for what an event display surface may say. See the
 * status/microcopy tables in issue #52. This function is pure: pass `now` and
 * `viewerTz` in tests.
 */
export function resolveEventDisplay(
  event: DisplayEventLike,
  options: ResolveDisplayOptions = {},
): EventDisplay {
  const online = isOnline(event)
  const schedule = event.schedule
  const viewerTz = options.viewerTz ?? viewerTimeZone()
  const eventTz = schedule ? scheduleTimeZone(schedule) : 'UTC'
  const displayZone = online ? viewerTz : eventTz
  const now = toDateTime(options.now ?? DateTime.now())
  const hasContact = Boolean(event.contactPhone)
  const hasWebsite = Boolean(event.website)

  const recurrence = schedule?.recurrenceType ?? null
  const kind = eventKind(schedule)
  // Capacity is a server-owned boolean (SahajCloud#601). The widget never counts
  // registrations. This is coalesced so an absent flag degrades to not-full.
  const atCapacity = event.registrationsFull ?? false
  // Terminal states report not-full. Fullness is moot once an event has ended or
  // gone inactive, and their own copy must win. Together with the started-course
  // check below, this mirrors the server's gate order (ended, then started
  // course, then full). So `full` is true only when it is the reason
  // registration is blocked. That is what lets every surface reading it first
  // (`blockedMessage`, the Today chip) stay correct without its own precedence.
  const base = { online, kind, full: false }

  if (!schedule || isInactive(event, now))
    return terminalDisplay(base, 'inactive', hasContact, hasWebsite)

  const endTime = schedule.endTime
  const firstStart = scheduleStart(schedule)
  const candidates = sessionsOf(schedule, now)
  const next = nextSessionOf(schedule, now)

  // A class with none left is inactive, above. A one-off or course is over.
  if (!next) return terminalDisplay(base, 'ended', hasContact, hasWebsite)

  const nextDisplay = next.setZone(displayZone)
  const live = now >= next && now <= occurrenceEnd(next, endTime)

  let status: EventStatus

  if (live || nextDisplay.hasSame(now.setZone(displayZone), 'day')) status = 'today'
  else if (now < firstStart) status = 'upcoming'
  else if (kind === 'course') status = 'started'
  else if (kind === 'class') status = 'running'
  // A one-off past its `firstDate` whose (diverging) occurrence is still ahead:
  // this is data drift. The future occurrence is what counts.
  else status = 'upcoming'

  // Course registration binds to the full run, and closes at the first session.
  // This is independent of the status label: a course live in its first session
  // already reads "Today", but is closed.
  const courseStarted = kind === 'course' && now >= firstStart
  // A started course is already closed for a stronger reason, so it never also
  // reports full (the server refuses it with `registration_closed`, not
  // `event_full`).
  const full = !courseStarted && atCapacity
  const registration: RegistrationState = courseStarted ? 'closed' : full ? 'hidden' : 'open'

  // Distinct display-zone weekdays across the upcoming occurrences, capped at
  // the authored pattern size (weekly) or one (other patterns). Wednesday 19:30
  // in Prague is Thursday 04:30 in Sydney. Labels come from instants, not
  // pattern.
  const weekdayTarget = recurrence === 'WEEKLY' ? schedule.weekdays?.length || 1 : 1
  const weekdayInstants: DateTime[] = []
  const seenWeekdays = new Set<number>()

  for (const start of candidates) {
    if (weekdayInstants.length >= weekdayTarget) break
    const inZone = start.setZone(displayZone)

    if (!seenWeekdays.has(inZone.weekday)) {
      seenWeekdays.add(inZone.weekday)
      weekdayInstants.push(inZone)
    }
  }

  // A class whose street names no place has no door to route to, like an inactive one.
  const actions: EventActionId[] = [
    ...(online || hasVagueAddress(event.address) ? [] : (['directions'] as const)),
    ...(hasWebsite ? (['website'] as const) : []),
    ...(hasContact ? (['contact'] as const) : []),
    'share',
  ]

  return {
    ...base,
    full,
    status,
    next: nextDisplay,
    nextEnd: occurrenceEnd(next, endTime).setZone(displayZone),
    origin: online ? next : null,
    firstSession: firstStart.setZone(displayZone),
    sessions: schedule.endingType === 'count' ? (schedule.count ?? null) : null,
    registration,
    weekdayInstants,
    actions,
    showNearby: full,
  }
}

/**
 * The town a class is IN, as a person would name it: its address's town, else the name of the
 * region it sits under. The town leads because a region can be one venue ("R. do Catete, 311"),
 * which says nothing beside the class.
 *
 * The where line, the online hosted-from line and the calendar entry each derived this for
 * themselves, and the calendar's copy trimmed while the other two did not (#572).
 */
export const localityName = (
  city?: string | null,
  regionName?: string | null,
): string | undefined => city?.trim() || regionName?.trim() || undefined

const baseCollator = new Intl.Collator(undefined, { sensitivity: 'base' })

/**
 * Whether two place names are the same name, case and accents aside ("brno" and "Brno"). One
 * collator for every call: `localeCompare` with options builds a new one each time, measured at
 * 3.3µs against 0.06µs, and a place line makes several calls per row.
 */
export const sameName = (a: string, b: string): boolean => baseCollator.compare(a, b) === 0

/**
 * An in-person class's street and town as one line, without saying the town twice. Hosts often
 * type the town into the street field as well ("32 Cejl, 602 00, Brno", or just "Sneek"), and a
 * plain join read "Brno, Brno". Only a last comma-separated part that IS the town counts, so
 * "Rue de Paris" in Paris keeps its town.
 */
export const streetAndCity = (street?: string | null, city?: string | null): string => {
  const s = street?.trim() ?? ''
  const c = city?.trim() ?? ''

  if (!s || !c) return s || c

  const last = s.split(',').at(-1)?.trim() ?? ''

  return sameName(last, c) ? s : `${s}, ${c}`
}
