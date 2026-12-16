import type { EventSchedule } from '@/types'

import { DateTime } from 'luxon'

import { fileStem } from './download'
import {
  DEFAULT_DURATION,
  scheduleOccursOn,
  scheduleStart,
  scheduleTimeZone,
  withEndTime,
} from './shape/event'
import { validateWebUrl } from './url'

/**
 * A hand-rolled iCalendar (RFC 5545) export with no runtime dependency, on a public bundle (#52):
 * `DTSTART;TZID` in the event's own zone, an `RRULE` from the structured schedule fields, `EXDATE`s
 * from the exclusion windows — so the importing app owns every timezone and DST conversion. IANA
 * TZIDs carry no VTIMEZONE: clients resolve those natively, a hand-generated one goes subtly wrong.
 */

/**
 * ⚠ **Not replaceable by a dependency, and that is measured (#105).** `datebook` (3.3 KiB gz) and
 * `calendar-link` (4.9 KiB gz, pulling dayjs in beside luxon) both emit a bare UTC `DTSTART` with
 * **no `TZID`**, so a weekly 19:00 London class silently becomes 18:00 after the October DST
 * change; `ics` (23.6 KiB gz) is heavier and no better. Recurrence in the viewer's zone is the job.
 */

/**
 * ⚠ **This block owns which rows each builder serves; no builder's doc below restates it** — a
 * roster repeated beside each builder goes stale one site at a time. Apple, Google and both Outlooks
 * **subscribe** to SahajCloud's own per-class feed, so those three builders only reshape the address
 * the event document carries; Yahoo has none, and `buildEventIcs` is the escape hatch built here.
 */

export type IcsEventInput = {
  id: number | string
  title: string
  schedule: EventSchedule
  description?: string | null
  location?: string | null
  url?: string | null
  /**
   * The class's own subscribable calendar address, read off the event document
   * (`events.calendarFeedUrl`).
   *
   * ⚠ **Never composed from `id`.** It carries a signed token, which is the feed's entire access
   * control — only SahajCloud can mint one, and a class with no address offers no subscribe row.
   */
  calendarFeedUrl?: string | null
  /**
   * The specific session to anchor a recurrence-less target on: the date the
   * viewer actually registered for. Only a target whose URL API has no
   * recurrence parameter reads it; a feed lists every session, so a subscribing
   * one has no anchor to move.
   */
  from?: Date | null
}

// The schedule time primitives are shared with the display resolver
// (shape/event.ts), so the endTime wire format and zone fallback live in
// exactly one place.
const eventZone = scheduleTimeZone
const seriesStart = scheduleStart

/** The RFC 5545 "floating local" stamp — combined with TZID on the property. */
const localStamp = (dt: DateTime): string => dt.toFormat("yyyyMMdd'T'HHmmss")

const utcStamp = (dt: DateTime): string => dt.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'")

/**
 * The end of an occurrence: the schedule's `endTime`, or `DEFAULT_DURATION` otherwise. A DTSTART
 * with no DTEND is legal (RFC 5545 §3.6.1: a zero-length instant), but every calendar app draws it
 * as a hairline and the provider URLs below require an end. It triggers on any end not strictly
 * after the start; `shape/calendar.ts` holds the grid to the same condition and constant.
 */
const occurrenceEnd = (start: DateTime, schedule: EventSchedule): DateTime => {
  const end = withEndTime(start, schedule.endTime)

  return end && end > start ? end : start.plus(DEFAULT_DURATION)
}

/**
 * The calendar day a date-only wire value means, in the event's zone. The CMS stores date pickers
 * as instants at midnight in *some* zone (UTC or the admin's), so read naively in a zone west of
 * that the instant lands on the previous local day. Normalizing via noon absorbs any offset up to
 * plus or minus 12 hours.
 */
const dateOnlyIn = (value: Date, zone: string): DateTime =>
  DateTime.fromJSDate(value).setZone(zone).plus({ hours: 12 }).startOf('day')

/**
 * The RRULE for a schedule, or null for a one-off. This reads only the fields
 * the discriminators (`recurrenceType`/`monthlyMode`/`endingType`) make
 * meaningful — the CMS form leaves stale values in the rest.
 *
 * Rebuilt here rather than taken from SahajCloud's `schedule.icalRule`, which its own ICS builder
 * rejects for the same four reasons: a non-recurring event gets `FREQ=DAILY;COUNT=1`, so a single
 * class imports as a series; its UTC `EXDATE` often fails to match a TZID-local instance, leaving a
 * cancelled session showing; it carries no `DTEND`; and it never folds at 75 octets. ⚠ The feed
 * carries no `monthDay`/`weekdayOfMonth`/`untilDate`/`exclusions` — build from the full event doc.
 */
export const buildRrule = (schedule: EventSchedule): string | null => {
  const type = schedule.recurrenceType

  if (!type) return null

  const parts = [`FREQ=${type}`]
  const interval = schedule.interval ?? 1

  if (interval > 1) parts.push(`INTERVAL=${interval}`)

  if (type === 'WEEKLY' && schedule.weekdays?.length) {
    parts.push(`BYDAY=${schedule.weekdays.join(',')}`)
  } else if (type === 'MONTHLY') {
    if (schedule.monthlyMode === 'weekday' && schedule.weekNumber && schedule.weekdayOfMonth) {
      parts.push(`BYDAY=${schedule.weekNumber}${schedule.weekdayOfMonth}`)
    } else {
      parts.push(`BYMONTHDAY=${schedule.monthDay ?? seriesStart(schedule).day}`)
    }
  }

  if (schedule.endingType === 'count' && schedule.count) {
    parts.push(`COUNT=${schedule.count}`)
  } else if (schedule.endingType === 'until' && schedule.untilDate) {
    // UNTIL must be UTC when DTSTART carries a TZID: the end of the until-DAY
    // in the event's own zone (a date-only value — normalized so a
    // west-of-UTC zone does not lose the final occurrence).
    const until = dateOnlyIn(schedule.untilDate, eventZone(schedule)).endOf('day')

    parts.push(`UNTIL=${utcStamp(until)}`)
  }

  return parts.join(';')
}

// This caps the per-window EXDATE expansion. An exclusion is a holiday or
// seasonal break, not a decade. Beyond this the loop truncates, instead of
// continuing.
const MAX_EXCLUSION_DAYS = 400

/** The occurrence instants (event-zone) skipped by the exclusion windows. */
export const exclusionDates = (schedule: EventSchedule): DateTime[] => {
  const zone = eventZone(schedule)
  const start = seriesStart(schedule)
  const dates: DateTime[] = []

  for (const exclusion of schedule.exclusions ?? []) {
    // Date-only values — normalized so the window lands on the intended days
    // in zones west of where the CMS stamped the midnight instant.
    const from = dateOnlyIn(exclusion.startDate, zone)
    const to = dateOnlyIn(exclusion.endDate ?? exclusion.startDate, zone)

    for (
      let day = from, steps = 0;
      day <= to && steps < MAX_EXCLUSION_DAYS;
      day = day.plus({ days: 1 }), steps++
    ) {
      if (scheduleOccursOn(day, schedule)) {
        // Anchors at the series' local start time — constant across DST
        // shifts.
        dates.push(day.set({ hour: start.hour, minute: start.minute }))
      }
    }
  }

  return dates
}

/** Escapes a TEXT property value per RFC 5545 (any newline form becomes \n). */
const escapeText = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')

const utf8 = new TextEncoder()

/**
 * Folds long content lines (RFC 5545 §3.1): max 75 OCTETS of UTF-8 per line,
 * and continuation lines start with a space (which costs one of their 75).
 * This iterates code points, so a multi-byte character is never split across
 * the fold.
 */
const fold = (line: string): string => {
  if (utf8.encode(line).length <= 75) return line

  const chunks: string[] = []
  let current = ''
  let octets = 0

  for (const char of line) {
    const size = utf8.encode(char).length
    const limit = chunks.length === 0 ? 75 : 74

    if (octets + size > limit) {
      chunks.push(current)
      current = char
      octets = size
    } else {
      current += char
      octets += size
    }
  }

  chunks.push(current)

  return chunks.join('\r\n ')
}

export type BuildIcsOptions = {
  /** DTSTAMP override for deterministic output (tests). */
  now?: Date
}

/**
 * The exported series anchor: a recurring series at its first session (RRULE COUNT counts from
 * DTSTART), a one-off at the session the viewer registered for or its next upcoming one, since a
 * rescheduled one-off may carry a stale `firstDate`. `from` cannot move a recurring anchor —
 * re-anchoring an 8-session course on session 5 would hand the importer eight more from there.
 */
const exportStart = (schedule: EventSchedule, from?: Date | null): DateTime =>
  schedule.recurrenceType ? seriesStart(schedule) : occurrenceStart(schedule, from)

/**
 * The anchor for a target whose URL API has no recurrence parameter: the session the viewer
 * registered for, or the next upcoming one. Never the series start, which is what `exportStart`
 * gives a recurring event — a weekly class that has run since 2019 would otherwise drop a 2019
 * date into the viewer's calendar and call it done.
 */
const occurrenceStart = (schedule: EventSchedule, from?: Date | null): DateTime => {
  const anchor = from ?? schedule.upcomingDates?.[0]

  return anchor ? DateTime.fromJSDate(anchor).setZone(eventZone(schedule)) : seriesStart(schedule)
}

/** The full VCALENDAR text for an event, ready to serve as an `.ics` download. */
export function buildEventIcs(input: IcsEventInput, options: BuildIcsOptions = {}): string {
  const { schedule } = input
  const zone = eventZone(schedule)
  const start = exportStart(schedule, input.from)
  const end = occurrenceEnd(start, schedule)
  const rrule = buildRrule(schedule)

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    // Identifies the software that produced the file, so it is deliberately NOT the tenant's
    // name — a per-client PRODID would be a claim about who generated the calendar, which is
    // not the same question as whose classes it lists.
    'PRODID:-//SY Developers//Atlas//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // ⚠ The calendar's dedupe key **must stay tenant-independent**: one class exported from several
    // client embeds has to land on one entry. The host part is an opaque namespace, not a link,
    // pinned to where the id comes from rather than the serving origin — which is consolidating
    // (#148) as the canonical moves to per-owner domains (#156 programme).
    `UID:event-${input.id}@cloud.sydevelopers.com`,
    `DTSTAMP:${utcStamp(DateTime.fromJSDate(options.now ?? new Date()))}`,
    `SUMMARY:${escapeText(input.title)}`,
    `DTSTART;TZID=${zone}:${localStamp(start)}`,
    `DTEND;TZID=${zone}:${localStamp(end)}`,
    ...(rrule ? [`RRULE:${rrule}`] : []),
    ...exclusionDates(schedule).map((dt) => `EXDATE;TZID=${zone}:${localStamp(dt)}`),
    ...(input.location ? [`LOCATION:${escapeText(input.location)}`] : []),
    ...(input.description ? [`DESCRIPTION:${escapeText(input.description)}`] : []),
    // A URI value, not TEXT — no escaping, but strip control chars so an
    // embedded CRLF (which z.string().url() tolerates) cannot inject
    // calendar lines.
    ...(input.url ? [`URL:${input.url.replace(/[\r\n]/g, '')}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return lines.map(fold).join('\r\n') + '\r\n'
}

/** The body text a provider link carries: the blurb, then the event's own page. */
const details = (input: IcsEventInput): string =>
  [input.description, input.url].filter(Boolean).join('\n\n')

/**
 * The class's feed address as SahajCloud minted it, or `undefined` for a class with no address and
 * for one that is not `http(s)`. Refusing a foreign scheme is the point: each row below rewrites or
 * re-encodes this string. It asks `validateWebUrl` rather than restating the regex, so
 * `shape/href.ts`'s list of the http(s) guards stays the whole list, and nothing below re-tests it.
 */
function feedAddress(input: IcsEventInput): string | undefined {
  return validateWebUrl(input.calendarFeedUrl?.trim())
}

/**
 * The `webcal://` form of the class's feed address — the one URL that makes a
 * calendar APP offer to subscribe rather than download.
 *
 * Nothing here keeps a subscription current: SahajCloud serves that address as a
 * live `.ics` document, and the subscriber's calendar re-reads it on its own
 * schedule. That is what clears a cancelled session from their calendar.
 *
 * Opening it hands macOS and iOS to Calendar.app, which asks whether to
 * subscribe. There is no add-by-URL endpoint to go through, and no file to find
 * in Downloads — which was the whole complaint behind #368.
 */
export function buildFeedSubscribeUrl(input: IcsEventInput): string | undefined {
  const address = feedAddress(input)

  // Slicing from the colon the guard admitted keeps this agreeing with it: a second
  // `/^https?:/i` here would refuse a scheme `validateWebUrl` was widened to admit,
  // dropping the row rather than swapping its scheme.
  return address ? `webcal:${address.slice(address.indexOf(':') + 1)}` : undefined
}

/**
 * Google Calendar: the `webcal://` address percent-encoded onto `cid`.
 *
 * This replaced an `action=TEMPLATE` link carrying `dates`, `ctz` and
 * `recur=RRULE:`. That link added ONE event the viewer then owned a copy of, so
 * a cancelled session stayed in their calendar for good. `cid` subscribes
 * instead, which is what makes the class keep itself current.
 */
export function buildGoogleCalendarUrl(input: IcsEventInput): string | undefined {
  const feed = buildFeedSubscribeUrl(input)

  return feed
    ? `https://calendar.google.com/calendar/r?${new URLSearchParams({ cid: feed }).toString()}`
    : undefined
}

/**
 * Outlook's two deep-link hosts. Both serve the same routes under the same paths; only the host
 * differs — `outlook.live.com` is a personal Microsoft account, `outlook.office.com` a work/school
 * (Microsoft 365) one. A viewer signed into the wrong one gets asked to sign in, which is why both
 * are offered rather than guessed at.
 */
const OUTLOOK_HOSTS = {
  live: 'https://outlook.live.com',
  office: 'https://outlook.office.com',
} as const

export type OutlookFlavor = keyof typeof OUTLOOK_HOSTS

/**
 * Outlook's add-from-web route — the feed address, so a subscription carries every session; `url`
 * carries the `https://` form, not `webcal:`, since Outlook on the web fetches the feed itself.
 * ⚠ **Microsoft documents no subscribe route** and both hosts answer 417 to every path a script can
 * try, a bogus one included, so only a signed-in click is evidence; the shape is the libraries'.
 */
function buildOutlookSubscribeUrl(input: IcsEventInput, flavor: OutlookFlavor): string | undefined {
  const address = feedAddress(input)

  if (!address) return undefined

  const params = new URLSearchParams({ url: address, name: input.title })

  return `${OUTLOOK_HOSTS[flavor]}/calendar/0/addfromweb?${params.toString()}`
}

/**
 * What the Outlook.com and Office 365 rows link to: the subscription where the
 * class has a feed address, and the compose link below otherwise.
 *
 * ⚠ **The choice lives here rather than in the menu**, because every fact behind
 * it is in this file — which endpoint can carry a series, and what each one needs.
 * It also keeps the revert one file wide, should a signed-in click find the
 * add-from-web route opening an add-event form (#428).
 */
export function buildOutlookCalendarUrl(input: IcsEventInput, flavor: OutlookFlavor): string {
  return buildOutlookSubscribeUrl(input, flavor) ?? outlookComposeUrl(input, flavor)
}

/**
 * An Outlook.com / Office 365 compose link — one session, not the series.
 * ⚠ **The fallback for a class with no feed address**, kept because this row needs no address at
 * all. `startdt`/`enddt` are absolute UTC instants: the compose API takes no timezone and **no
 * recurrence parameter**, so this is one occurrence anchored by `occurrenceStart`.
 */
function outlookComposeUrl(input: IcsEventInput, flavor: OutlookFlavor): string {
  const { schedule } = input
  const start = occurrenceStart(schedule, input.from)
  const end = occurrenceEnd(start, schedule)

  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: input.title,
    startdt: start.toUTC().toISO() ?? '',
    enddt: end.toUTC().toISO() ?? '',
  })

  const body = details(input)

  if (body) params.set('body', body)
  if (input.location) params.set('location', input.location)

  return `${OUTLOOK_HOSTS[flavor]}/calendar/0/deeplink/compose?${params.toString()}`
}

/**
 * A Yahoo Calendar link. `v=60` is the only version its endpoint accepts.
 * `st`/`et` are UTC stamps. Like Outlook, it carries no recurrence, so it
 * gets the single occurrence the viewer registered for.
 */
export function buildYahooCalendarUrl(input: IcsEventInput): string {
  const { schedule } = input
  const start = occurrenceStart(schedule, input.from)
  const end = occurrenceEnd(start, schedule)

  const params = new URLSearchParams({
    v: '60',
    title: input.title,
    st: utcStamp(start),
    et: utcStamp(end),
  })

  const body = details(input)

  if (body) params.set('desc', body)
  if (input.location) params.set('in_loc', input.location)

  return `https://calendar.yahoo.com/?${params.toString()}`
}

/** A filesystem-safe `.ics` filename for the download. */
export const icsFileName = (title: string): string => `${fileStem(title, 'event')}.ics`
