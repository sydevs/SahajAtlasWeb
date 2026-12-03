// Which calendar view an address opens, and what that means for the panel it opens in. Split from
// `calendar.ts` because the boot panel and the loading chrome ask these questions, and they sit in
// the eager graph: `calendar.ts` carries the feed expansion and the month grid, and luxon behind
// both, none of which a placeholder can run.

/** The calendar's two views. Month is the default, so only the Week is ever named in a route. */
export type CalendarViewName = 'month' | 'week'

/**
 * The Week's own segment under `/calendar`. The view is a route rather than a parameter so that
 * nothing has to detect it: `resolveStack` reads it, and every reader of the stack already holds
 * the answer (#576). `RESERVED_SLUGS` reserves the word on both sides of the wire.
 */
export const WEEK_SEGMENT = 'week'

/** The calendar's own routes, Month first. The one place either one is spelled. */
export const CALENDAR_PATH = '/calendar'
export const CALENDAR_WEEK_PATH = `${CALENDAR_PATH}/${WEEK_SEGMENT}`

// The Week's first day, when it is not today. Its own word rather than the `dates` filter, so the
// arrows never touch a range the visitor chose. It names WHICH week; the segment above names the
// view, so `/calendar/week?week=2026-12-29` reads as one and the other.
export const WEEK_PARAM = 'week'

/** The route a view opens at, which the view switch and the Week's own links navigate to. */
export const calendarViewPath = (view: CalendarViewName): string =>
  view === 'week' ? CALENDAR_WEEK_PATH : CALENDAR_PATH

/**
 * Whether a calendar in this view fills the widget rather than the 352px panel: the Month, above
 * the wide crossing (#331). The Week is one column and keeps the panel, so the map stays in view.
 *
 * The rule itself, for the view that has no stack entry to hand — the calendar's own header, which
 * knows it is the calendar. Readers holding an entry take `isCalendarFullWidth` (`path.ts`).
 */
export const isFullWidthCalendarView = (isWide: boolean, view: CalendarViewName): boolean =>
  isWide && view === 'month'

const LEGACY_VIEW_PARAM = 'view'

/**
 * `/calendar?view=week` rewritten to `/calendar/week`, and any other route returned unchanged.
 *
 * The parameter shipped in #538 and is in the wild — in a host's `route` attribute and in links
 * people saved — so it stays readable, as a redirect rather than a second way to name the view.
 * This runs on every route entering the history, which is what keeps the boot panel from drawing
 * the Month for an address that means the Week: the old shape never reaches a reader.
 */
export const canonicalCalendarRoute = (route: string): string => {
  const cut = route.search(/[?#]/)
  const pathname = cut === -1 ? route : route.slice(0, cut)
  const rest = cut === -1 ? '' : route.slice(cut)

  if (pathname !== CALENDAR_PATH || !rest.startsWith('?')) return route

  const hash = rest.indexOf('#')
  const params = new URLSearchParams(hash === -1 ? rest.slice(1) : rest.slice(1, hash))

  if (params.get(LEGACY_VIEW_PARAM) !== 'week') return route

  params.delete(LEGACY_VIEW_PARAM)

  const query = params.toString()

  return `${CALENDAR_WEEK_PATH}${query ? `?${query}` : ''}${hash === -1 ? '' : rest.slice(hash)}`
}
