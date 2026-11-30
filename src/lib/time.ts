/**
 * The one place a date or a time becomes words: an `Intl` format in the locale `regionalLocale`
 * picks. The order, separators, clock and day periods are Intl's data, never assembled by hand.
 */
import { DateTime, Info } from 'luxon'

/**
 * Whether two instants read as the same wall-clock time — i.e. they share a UTC
 * offset at that moment, so converting between them changes nothing. Compares
 * the OFFSET rather than the zone id so it also catches distinct zones that
 * agree right now (Europe/London and Europe/Lisbon in winter), which is what
 * matters when deciding whether a "…in <city>" conversion adds any
 * information.
 */
export const sameWallClock = (a: DateTime | null, b: DateTime | null): boolean =>
  Boolean(a && b && a.offset === b.offset)

/**
 * The city an IANA zone is named for — "America/Vancouver" → "Vancouver".
 *
 * This is deliberately the *timezone's* city, instead of a geolocated one.
 * It names the clock the time is being quoted in, and it is always
 * municipal-level (IP geolocation swings between a neighbourhood and a
 * whole province), and it needs no lookup. The trade-off is that a zone
 * names one representative city for everyone in it, so a viewer in Munich
 * sees "Berlin".
 */
export function zoneCity(zone: string | null | undefined): string {
  const city = zone?.split('/').pop()

  return city ? city.replace(/_/g, ' ') : ''
}

/**
 * An instant's wall clock, re-pinned to one fixed calendar day.
 *
 * `formatRange` widens its pattern to a full date on each end as soon as the two
 * instants fall on different calendar days, and no option turns that off (#325).
 * An occurrence spans at most one night (`withEndTime`), so those dates say
 * nothing. The day is in UTC, where no transition can swallow the wall clock it
 * carries.
 *
 * An overnight range therefore reaches `formatRange` with its start later than
 * its end — pinned 21:30 against pinned 00:30. No spec or MDN text covers that
 * pair, but every locale checked renders it in the order given. Do not "fix" it:
 * re-dating the end restores the day boundary, and swapping the arguments prints
 * the range backwards.
 */
const wallClockOnOneDay = (at: DateTime): Date => new Date(Date.UTC(2000, 0, 1, at.hour, at.minute))

// One formatter per locale for the widget's lifetime: a results page formats a time per row.
const clocks = new Map<string, Intl.DateTimeFormat>()

const clock = (locale: string): Intl.DateTimeFormat => {
  let found = clocks.get(locale)

  if (!found) {
    // `timeStyle: 'short'` is the locale's everyday time, as `toLocaleTimeString` writes it.
    found = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'UTC' })
    clocks.set(locale, found)
  }

  return found
}

/**
 * Event times in the locale's own clock, through `formatRange`, which collapses a shared day
 * period onto the end ("6:00 – 7:00 PM") and keeps each locale's separator and suffix
 * ("18:00–19:00 Uhr").
 *
 * Both endpoints are read in the start's zone — a caller may hand over either — and pinned to one
 * calendar day, so an overnight range keeps its locale's hour-range pattern instead of widening
 * into two full dates (`wallClockOnOneDay`).
 */
export function formatTimeRange(start: DateTime, end: DateTime | null, locale: string): string {
  const endInZone = end?.setZone(start.zone) ?? null
  const formatter = clock(locale)
  const from = wallClockOnOneDay(start)

  if (!endInZone || +endInZone === +start) return formatter.format(from)

  const to = wallClockOnOneDay(endInZone)
  const parts = formatter.formatRangeToParts(from, to)

  // A range that wraps past midnight and runs twelve hours or more (5 PM to noon) has one day
  // period at both ends, and `formatRange` writes it once: "5:00 – 12:00 PM" reads as a morning
  // start. Each end is then written whole, joined by the locale's own mark.
  if (+to < +from && parts.filter((part) => part.type === 'dayPeriod').length === 1) {
    const endsAt = parts.findIndex((part) => part.source === 'endRange')

    return `${formatter.format(from)}${parts[endsAt - 1]?.value ?? ' – '}${formatter.format(to)}`
  }

  return parts.map((part) => part.value).join('')
}

/** The hour a time-of-day filter stands for, to format like any class's time. Hour 24 is midnight. */
export const wallClock = (hour: number): DateTime => DateTime.utc(2000, 1, 1, hour % 24)

/**
 * A date the way the class page writes it: "Wed 11 Nov" on a UK browser, "Wed, Nov 11" on a US
 * one. `weekday: false` drops the day name where the words around it already say it ("Started 8
 * Jul"), and `'long'` writes it in full for a heading ("Thursday 12 Nov"). The year joins only when it is not this year's, so a series that began in 2022 does not
 * pass for this December.
 */
export function formatDate(
  at: DateTime,
  locale: string,
  { weekday = 'short' }: { weekday?: 'short' | 'long' | false } = {},
): string {
  return at.setLocale(locale).toLocaleString({
    weekday: weekday || undefined,
    day: 'numeric',
    month: 'short',
    year: at.year === DateTime.now().setZone(at.zone).year ? undefined : 'numeric',
  })
}

/** A date in full words: "Tuesday 17 November" in the UK, "Tuesday, November 17" in the US. */
export const formatLongDate = (at: DateTime, locale: string): string =>
  at.setLocale(locale).toLocaleString({
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: at.year === DateTime.now().setZone(at.zone).year ? undefined : 'numeric',
  })

/**
 * Two dates as one span, the way the locale joins them: "16 – 22 Nov" in the UK, "Nov 16 – 22" in
 * the US, with the month or year written twice only where they differ.
 */
export const formatDateRange = (start: DateTime, end: DateTime, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: end.year === DateTime.now().setZone(end.zone).year ? undefined : 'numeric',
    timeZone: 'UTC',
  }).formatRange(
    new Date(Date.UTC(start.year, start.month - 1, start.day)),
    new Date(Date.UTC(end.year, end.month - 1, end.day)),
  )

/**
 * The weekday weeks start on, as Luxon numbers them: 1 for Monday, 7 for Sunday. `region` is the
 * visitor's own (`browserRegion`), because this reads a region and `regionalLocale`'s tag carries
 * one picked for date order — `en-GB` for a pt-BR visitor, whose weeks start Sunday.
 */
export const firstWeekday = (locale: string, region?: string): number =>
  Info.getStartOfWeek({ locale: region ? `${locale.split('-')[0]}-${region}` : locale })

/** A weekday's name: "Wednesday", or "Wed" when `short`. */
export const formatWeekday = (
  at: DateTime,
  locale: string,
  width: 'long' | 'short' = 'long',
): string => at.setLocale(locale).toLocaleString({ weekday: width })

/** The seven weekday names, Monday first, so an ISO weekday `n` is `[n - 1]`: "Mon", "Tue"… */
export const weekdayNames = (locale: string, width: 'long' | 'short' = 'long'): string[] =>
  Info.weekdays(width, { locale })

/** A month and its year: "November 2026". */
export const formatMonth = (at: DateTime, locale: string): string =>
  at.setLocale(locale).toLocaleString({ month: 'long', year: 'numeric' })

/**
 * How far off a date is, counted in `unit`, to lead a phrase: "Today", "Next week", "In 2 weeks".
 * Intl writes these words to sit mid-sentence, so only the first letter is raised.
 */
export function formatRelativeDate(
  at: DateTime,
  locale: string,
  unit?: 'days' | 'weeks' | 'months',
): string {
  const words = at.setLocale(locale).toRelativeCalendar({ unit }) ?? ''

  return words.charAt(0).toLocaleUpperCase(locale) + words.slice(1)
}

const dayFirst = (locale: string): boolean => {
  const parts = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).formatToParts(0)

  return parts.find((p) => p.type === 'day' || p.type === 'month')?.type === 'day'
}

/**
 * `language` in a browser locale's region, on that locale's clock: `en-CZ` for cs-CZ. CLDR has no
 * English for some regions, and Intl drops the region rather than saying so — `en-BR` resolves to
 * plain `en`, which is US date order. So the region is probed, never listed: the set is CLDR's
 * and every browser ships its own. A dropped region falls back to the `GB` or `US` base matching
 * the browser's own day/month order, and either way the clock is stated outright when it differs
 * (`en-GB-u-hc-h12`). Null for a tag Intl refuses.
 *
 * ⚠ The result's region is then a date-order choice, not the visitor's: pt-BR formats through
 * `en-GB`. Anything that needs where the visitor is reads `browserRegion`.
 */
const inBrowserRegion = (language: string, browser: string): string | null => {
  try {
    const { region } = new Intl.Locale(browser).maximize()
    const requested = region ? `${language}-${region}` : language
    const resolved = new Intl.DateTimeFormat(requested).resolvedOptions().locale
    const tag =
      new Intl.Locale(resolved).region === region
        ? requested
        : `${language}-${dayFirst(browser) ? 'GB' : 'US'}`
    const hourCycle = (of: string) =>
      new Intl.DateTimeFormat(of, { hour: 'numeric' }).resolvedOptions().hourCycle
    const browserCycle = hourCycle(browser)

    return browserCycle && hourCycle(tag) !== browserCycle ? `${tag}-u-hc-${browserCycle}` : tag
  } catch {
    return null
  }
}

// Asked per card on every render, and each answer builds two Intl formatters.
const regional = new Map<string, string>()

/**
 * The locale to format dates and times in. The browser's FIRST language decides, as it does for
 * `toLocaleTimeString()`: en-GB or en-US as given, and for a browser whose first language is
 * another, the page's language in that browser's region and on its clock (`inBrowserRegion`).
 * An English entry further down says nothing about the visitor's clock: Chrome and Firefox list
 * en-US after the visitor's own language by default.
 */
export function regionalLocale(
  locale: string,
  // An older webview has `navigator` but no `languages`.
  browserLocales: readonly string[] = typeof navigator === 'undefined'
    ? []
    : (navigator.languages ?? []),
): string {
  const language = locale.split('-')[0].toLowerCase()
  const [first] = browserLocales

  if (!first) return locale
  if (first.split('-')[0].toLowerCase() === language) return first

  const key = `${locale}|${first}`
  let found = regional.get(key)

  if (found === undefined) {
    found = inBrowserRegion(language, first) ?? locale
    regional.set(key, found)
  }

  return found
}

// Asked per card on every render, like `regionalLocale`, and `maximize` is a CLDR lookup.
const regions = new Map<string, string | undefined>()

/**
 * Where the visitor is, from the browser's FIRST language — `BR` for pt-BR. Every region decision
 * reads this, never `regionalLocale`'s tag, whose region is picked for date order: a pt-BR
 * visitor formats through `en-GB`, which would read miles and start weeks on Monday. Undefined
 * when the browser names no language, or a tag Intl refuses.
 */
export function browserRegion(
  // An older webview has `navigator` but no `languages`.
  browserLocales: readonly string[] = typeof navigator === 'undefined'
    ? []
    : (navigator.languages ?? []),
): string | undefined {
  const [first] = browserLocales

  if (!first) return undefined
  if (regions.has(first)) return regions.get(first)

  let found: string | undefined

  try {
    found = new Intl.Locale(first).maximize().region
  } catch {
    found = undefined
  }

  regions.set(first, found)

  return found
}
