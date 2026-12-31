import type { DisplayEventLike, EventDisplay, EventKind, EventStatus } from '@/lib/shape'
import type { EventAddress, PlaceAncestor, RegionRef } from '@/types'
import type { DateTime } from 'luxon'

import { useTranslation } from 'react-i18next'

import { useLocale } from './use-locale'

import {
  fullPlaceLines,
  hasApproximatePlace,
  listPlaceLine,
  placeParts,
  resolveEventDisplay,
  scheduleNamesZone,
} from '@/lib/shape'
import { formatDate, formatTimeRange, formatWeekday, sameWallClock, zoneCity } from '@/lib/time'

/** This is what the formatting layer reads on top of the resolver input: the address and
 *  region refs that feed the where and origin strings, when the surface has them. */
export type DisplayableEvent = DisplayEventLike & {
  /** The language a not-offered read answered in, which the translatable place parts carry. */
  translationFallback?: string | null
  /** The language codes the class is held in, which the chips name. */
  languages?: string[]
  address?: EventAddress | null
  region?: RegionRef | null
  ancestry?: readonly PlaceAncestor[] | null
}

/** The class page's address: what a visitor looks for at the door leads, the rest fades below. */
type PageAddress =
  /** `lang` is the language the building and the room came back in, where that is not the one read. */
  { named: string[]; lang?: string } | { named?: undefined; street: string; rest: string }

export type EventDisplayStrings = {
  /** The raw resolved state, for surfaces that need more than strings. */
  display: EventDisplay
  /** What each surface shows, decided in one place by {@link surfaceView}. */
  surfaces: Record<EventSurface, EventSurfaceView>
  /** Whether the time lines name the zone they are in ("7:00 PM London time"). */
  namesZone: boolean
  /**
   * The class page's street address, which it offers to copy, laid out: the building and the room
   * lead where it names either ("Quaker Meeting House", "Hall B"), else the street leads the rest.
   * Null online, and for a listing that hides its street.
   */
  pageAddress: PageAddress | null
  /** For an online event only, the HOST's clock, faded below the where line, such as
   *  "Wed 7:30 PM Prague time." This is null for a physical event. */
  whereSubtext: string | null
  registerLabel: string
  /** This is under-button microcopy, in render order. It is a closed set. See issue #52. */
  microcopy: string[]
  /** This is a contact-dependent helper for closed or full states, or null. */
  contactHelper: string | null
  /** This is the one message for a non-open registration: full, ended, closed, or inactive.
   *  It is null when registration is open. Deep-linked register routes and the
   *  register slot both read this, instead of re-deriving state into copy. */
  blockedMessage: string | null
}

/** A monthly rule's week, in words — the class page's, and the Time step's choice of it. */
export const WEEK_NUMBER_KEYS = {
  '1': 'event.recurrence.monthly_1st',
  '2': 'event.recurrence.monthly_2nd',
  '3': 'event.recurrence.monthly_3rd',
  '4': 'event.recurrence.monthly_4th',
  '-1': 'event.recurrence.monthly_last',
} as const

/** Where an event shows: its class page, or a list card (and the summary that reuses it). */
export type EventSurface = 'page' | 'card'

export type EventSurfaceView = {
  /** The calendar fact. `primary` leads: the pattern ("Every Wednesday") for a recurring event,
   *  else the when line, which is the date or a message. `detail` is faded beneath it. */
  when: { primary: string; time: string | null; detail: string | null }
  /** The one-line location. A card's leaves out what the listing page names: "Hosted from London,
   *  United Kingdom" online, else the building or street, town, state and country. The page's is
   *  "Online • Hosted from …", else the full address with its postcode, scoped to nothing:
   *  "120 Heath St, London NW3 1DR, England, United Kingdom". */
  where: string
  /** "Weekly class", "Course · 8 sessions", "One-off class", or null. */
  type: string | null
  /** The language codes to name. A card leaves them out for a class held only in the viewer's
   *  language, and names every one of a class held in several, the viewer's included, so the chip
   *  never reads as "not yours". */
  languages: string[]
  /** The Today chip. A full class gets none, so it never invites joining a session it cannot;
   *  its faded line still says "Today". */
  today: boolean
}

/** What {@link surfaceView} chooses between: the resolved state and its strings. */
export type SurfaceParts = {
  status: EventStatus
  kind: EventKind
  full: boolean
  hasNext: boolean
  /** The pattern, such as "Every Wednesday", set only for a recurring event with a session ahead. */
  recurrenceLine: string | null
  /** The next-session, first-session, or terminal line. */
  whenLine: string
  /** The next session's start, with its clock named where that tells the viewer something. */
  startTime: string | null
  /** The same with its end. */
  timeRange: string | null
  /** Null for an inactive listing. */
  typeLabel: string | null
  /** The language codes the class is held in. */
  languages: string[]
  /** The class is held in the viewer's language and no other. */
  ownLanguageOnly: boolean
  /** A plain weekly class, the default shape. */
  isDefaultType: boolean
  /** A row's location line, less what the listing page names. */
  listWhere: string
  /** The class page's, with its postcode and nothing left out. */
  pageWhere: string
}

/**
 * Decides what one surface says about an event, so no component re-derives state. "Today" shows
 * once on every surface: a card that leads with its pattern carries it as a chip and drops the
 * faded line; everywhere else the when line says it. The list card (#72) and the map-pin popover
 * read the same `card` view, so the two cannot drift.
 */
export function surfaceView(parts: SurfaceParts, surface: EventSurface): EventSurfaceView {
  const { status, kind, full, hasNext, recurrenceLine, whenLine } = parts
  const card = surface === 'card'
  // A card is for triage: the start time, and no "Next session" line. The panel carries the detail.
  const time = card ? parts.startTime : parts.timeRange
  const where = card ? parts.listWhere : parts.pageWhere
  const todayChip = card && recurrenceLine !== null && status === 'today' && !full
  const languages = card && parts.ownLanguageOnly ? [] : parts.languages

  if (!recurrenceLine) {
    // A one-off or terminal line is the date or the message itself, so it takes a time only
    // when a session is ahead.
    return {
      when: { primary: whenLine, time: hasNext ? time : null, detail: null },
      where,
      type: parts.typeLabel,
      languages,
      today: false,
    }
  }

  // "Started …" means something only for a course, a run with an end.
  let detail: string | null = whenLine

  if (status === 'started') detail = kind === 'course' ? whenLine : null
  else if (card && (status === 'running' || todayChip)) detail = null

  return {
    when: { primary: recurrenceLine, time, detail },
    where,
    // The plain weekly class is the default shape, and naming it on a card adds nothing.
    type: card && parts.isDefaultType ? null : parts.typeLabel,
    languages,
    today: todayChip,
  }
}

type Resolved = {
  deps: readonly unknown[]
  /** The strings for one page, which differ only in the card's place line. */
  finish: (listedUnder?: number) => EventDisplayStrings
  byPage: Map<number | undefined, EventDisplayStrings>
}

// Every caller in one render pass reads this one reading, so no page resolves either side of a
// bucket edge and then reads from both (#756). A microtask ends the pass, and the next render
// reads the clock again. shortcut: a concurrent render that yields re-reads it mid-pass; carry
// the reading in context if a page is ever seen straddling an edge again.
let passClock = 0

const renderClock = () => {
  if (passClock === 0) {
    passClock = Date.now()
    queueMicrotask(() => (passClock = 0))
  }

  return passClock
}

// One resolve per event for every surface that asks, wherever it sits in the tree (#505): a
// class page's facts, actions and Register each call the hook, and share this. ⚠ Written during
// render, which holds only while an entry is a pure function of `event` and the deps below: a
// discarded concurrent render then seeds the value every later one would have computed anyway.
const resolved = new WeakMap<DisplayableEvent, Resolved>()

/**
 * This is the one formatting layer over `resolveEventDisplay`.
 * Every surface that renders event strings, the panel, the card, the form and share headers, reads them from here.
 * So type, status, and time copy can never diverge between surfaces. See issue #52.
 *
 * `listedUnder` is the region whose page lists the event: a card's line leaves out that region
 * and every one above it, which the page already names.
 *
 * Call it wherever the strings are needed: every caller holding the same event shares one resolve.
 */
export function useEventDisplay(
  event: DisplayableEvent,
  listedUnder?: number,
): EventDisplayStrings {
  const { t } = useTranslation()
  const { locale, formatLocale, countryName, languageCode, copyRevision } = useLocale()
  // The resolver reads the wall clock.
  // A stable event identity, through TanStack's structural sharing, would otherwise freeze
  // "Today" and open-versus-closed for as long as a surface stays mounted.
  // A minute bucket in the dependency list lets any re-render past a minute boundary pick up fresh state, with no ticker.
  const minute = Math.floor(renderClock() / 60_000)
  const build = (): Resolved['finish'] => {
    const display = resolveEventDisplay(event)
    const schedule = event.schedule
    const { kind, status, full, next, nextEnd, origin, firstSession, sessions } = display

    const date = (dt: DateTime) => formatDate(dt, formatLocale)
    const shortDate = (dt: DateTime) => formatDate(dt, formatLocale, { weekday: false })

    const sessionsLabel =
      sessions != null ? t('event.display.sessions_count', { count: sessions }) : null

    // ── Type label (derived, never host-set) ──
    let typeLabel: string | null

    // "Contact host for timings" already says what an inactive listing is.
    if (status === 'inactive') typeLabel = null
    else if (kind === 'oneoff') typeLabel = t('event.display.type_oneoff_class')
    else if (kind === 'course')
      typeLabel = sessionsLabel
        ? `${t('event.display.type_course')} · ${sessionsLabel}`
        : t('event.display.type_course')
    else {
      const interval = schedule?.interval ?? 1

      if (schedule?.recurrenceType === 'DAILY' && interval === 1)
        typeLabel = t('event.display.type_class_daily')
      else if (schedule?.recurrenceType === 'WEEKLY' && interval === 1)
        typeLabel = t('event.display.type_class_weekly')
      else if (schedule?.recurrenceType === 'WEEKLY' && interval === 2)
        typeLabel = t('event.display.type_class_fortnightly')
      else if (schedule?.recurrenceType === 'MONTHLY')
        typeLabel = t('event.display.type_class_monthly')
      else typeLabel = t('event.display.type_class')
    }

    const isDefaultType =
      kind === 'class' && schedule?.recurrenceType === 'WEEKLY' && (schedule?.interval ?? 1) === 1

    // ── Recurrence pattern line (weekday labels from display-zone instants) ──
    let recurrenceLine: string | null = null
    const recurrence = schedule?.recurrenceType

    if (next && recurrence) {
      const interval = schedule?.interval ?? 1
      const weekdayNames = display.weekdayInstants.map((dt) => formatWeekday(dt, formatLocale))
      const weekdays = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(
        weekdayNames,
      )

      if (recurrence === 'DAILY')
        recurrenceLine =
          interval > 1 ? t('event.recurrence.daily_n', { interval }) : t('event.recurrence.daily')
      else if (recurrence === 'WEEKLY') {
        if (interval === 2) recurrenceLine = t('event.recurrence.weekly_2', { weekday: weekdays })
        else if (interval > 2)
          recurrenceLine = t('event.recurrence.weekly_n', { interval, weekday: weekdays })
        else
          recurrenceLine =
            weekdayNames.length > 1
              ? t('event.recurrence.weekly_multi', { weekdays })
              : t('event.recurrence.weekly_1', { weekday: weekdays })
      } else if (schedule?.monthlyMode === 'weekday' && schedule.weekNumber)
        recurrenceLine = t(WEEK_NUMBER_KEYS[schedule.weekNumber], {
          weekday: formatWeekday(next, formatLocale),
        })
      else recurrenceLine = t('event.recurrence.monthly_date', { day: next.day })
    }

    // ── The authoritative when-line ──
    const chipDate = firstSession ?? next
    let whenLine: string

    if (status === 'inactive') whenLine = t('event.display.contact_for_timing')
    else if (status === 'ended') whenLine = t('event.display.class_ended')
    else if (status === 'today') whenLine = t('event.display.chip_today')
    else if (status === 'upcoming')
      whenLine =
        kind === 'oneoff' && next
          ? date(next)
          : t('event.display.first_session', { date: next ? date(next) : '' })
    else if (status === 'started')
      whenLine = [
        t('event.display.started_on', { date: chipDate ? shortDate(chipDate) : '' }),
        sessionsLabel,
      ]
        .filter(Boolean)
        .join(' · ')
    else whenLine = t('event.display.next_session', { date: next ? date(next) : '' })

    // ── Times ──
    // These are in the display zone — the viewer's for an online event — so they agree with the
    // weekday, the date and the calendar. Each names its clock by the zone's own city ("8:00 PM
    // Prague time"), which needs no lookup and exists for every zone, where EST does not.
    const namesZone = scheduleNamesZone(schedule)
    // An online time is always the viewer's, and always says so. An in-person time is the venue's,
    // and says so only when the viewer's clock differs at that moment. A schedule naming no usable
    // zone reads as UTC, a placeholder rather than a venue's clock, so an in-person time says
    // nothing instead of claiming "UTC time".
    const zoneLabel =
      next && (display.online || (namesZone && !sameWallClock(next, next.toLocal())))
        ? t('event.display.zone_time', { city: zoneCity(next.zoneName) })
        : null
    const withZone = (time: string) => (zoneLabel ? `${time} ${zoneLabel}` : time)
    const eventStartTime = next ? withZone(formatTimeRange(next, null, formatLocale)) : null
    const eventTimeRange = next
      ? withZone(formatTimeRange(next, schedule?.endTime ? nextEnd : null, formatLocale))
      : null

    // Where an online class is run from: its town, which says whose clock the class keeps, so no
    // page leaves it out, and its country where the page does not name it. Failing both, the city
    // its clock is named for.
    const hostedFrom = (within?: number) =>
      listPlaceLine({
        town: placeParts(event, countryName).town,
        country: placeParts(event, countryName, { listedUnder: within }).country,
      }) || zoneCity(origin?.zoneName)

    // ── Where ──
    // An inactive venue, or a street that names no place, has no precise location (#15): only the
    // town and the places above it, never the street address. One predicate, which the map reads
    // too, so `hasApproximatePlace` owns what counts as inactive and the two cannot disagree.
    const approximate = hasApproximatePlace(event)
    const listWhere = (listedUnder?: number) =>
      display.online
        ? t('event.display.hosted_from', { city: hostedFrom(listedUnder) })
        : listPlaceLine(placeParts(event, countryName, { listedUnder, approximate }))
    const pageParts = display.online ? null : placeParts(event, countryName, { approximate })
    const pageAddressLines = pageParts ? fullPlaceLines(pageParts) : []
    // The page has no Online tag beside its title, so its line says it.
    const pageWhere = display.online
      ? `${t('common.format.online')} • ${t('event.display.hosted_from', { city: hostedFrom() })}`
      : pageAddressLines.join(', ')
    const named = [pageParts?.building, pageParts?.room].filter((part): part is string => !!part)
    const [street, ...rest] = pageAddressLines
    const pageAddress: PageAddress | null =
      !pageParts || approximate
        ? null
        : named.length
          ? { named, lang: event.translationFallback ?? undefined }
          : street
            ? { street, rest: rest.join(', ') }
            : null
    // For an online event only, the host's own clock, faded under the where line, such as
    // "Wed 7:30 PM Prague time" — named like the viewer's time above it, so the two clocks read
    // the same way. The weekday shows ONLY when the host's day differs from the viewer's.
    let whereSubtext: string | null = null

    // Skipped where the viewer shares the host's offset, since it would restate the time above.
    // Comparing the OFFSET, not the zone id, also catches distinct zones that happen to agree
    // right now, such as Europe/London and Europe/Lisbon in winter.
    if (origin && next && !sameWallClock(origin, next)) {
      whereSubtext = [
        origin.weekday !== next.weekday ? formatWeekday(origin, formatLocale, 'short') : null,
        formatTimeRange(origin, null, formatLocale),
        namesZone ? t('event.display.zone_time', { city: zoneCity(origin.zoneName) }) : null,
      ]
        .filter(Boolean)
        .join(' ')
    }

    // ── Register slot ──
    const registerLabel = t(
      display.registration === 'closed'
        ? 'event.display.registration_closed'
        : 'event.display.register_now',
    )
    const microcopy: string[] = []

    if (full) microcopy.push(t('event.display.class_full'))
    else if (display.registration === 'open') {
      // The course note leads. The online mechanics note renders second. See issue #52.
      if (kind === 'course') microcopy.push(t('event.display.registration_required'))
      if (display.online) microcopy.push(t('event.display.online_joining_note'))
    }

    const hasContact = Boolean(event.contactPhone)
    const contactHelper =
      full && hasContact
        ? t('event.display.contact_to_join_full')
        : display.registration === 'closed' && hasContact
          ? t('event.display.contact_to_join_late')
          : null

    // This is one state-to-copy mapping for every surface that blocks registration.
    const blockedMessage = full
      ? t('event.display.class_full')
      : display.status === 'ended'
        ? t('event.display.class_ended')
        : display.registration === 'closed'
          ? t('event.display.registration_closed')
          : display.registration === 'hidden'
            ? t('event.display.contact_for_timing')
            : null

    const languages = event.languages ?? []
    const parts: Omit<SurfaceParts, 'listWhere'> = {
      status,
      kind,
      full,
      hasNext: next !== null,
      recurrenceLine,
      whenLine,
      startTime: eventStartTime,
      timeRange: eventTimeRange,
      typeLabel,
      languages,
      ownLanguageOnly: languages.length === 1 && languages[0].split('-')[0] === languageCode,
      isDefaultType,
      pageWhere,
    }

    const page = surfaceView({ ...parts, listWhere: '' }, 'page')

    return (listedUnder) => ({
      display,
      surfaces: {
        page,
        card: surfaceView({ ...parts, listWhere: listWhere(listedUnder) }, 'card'),
      },
      namesZone: zoneLabel !== null,
      pageAddress,
      whereSubtext,
      registerLabel,
      microcopy,
      contactHelper,
      blockedMessage,
    })
  }

  // Values, never `t` or `countryName`: each caller holds an identity of its own, so a shared
  // cache cannot key on one. Both follow these — `countryName` rebuilds on `locale` alone, and
  // what `t` answers moves only with `locale` or a bundle landing, which `copyRevision` counts.
  const deps = [locale, formatLocale, copyRevision, minute]
  let entry = resolved.get(event)

  if (!entry || entry.deps.some((dep, index) => !Object.is(dep, deps[index]))) {
    entry = { deps, finish: build(), byPage: new Map() }
    resolved.set(event, entry)
  }

  let strings = entry.byPage.get(listedUnder)

  if (!strings) {
    strings = entry.finish(listedUnder)
    entry.byPage.set(listedUnder, strings)
  }

  return strings
}
