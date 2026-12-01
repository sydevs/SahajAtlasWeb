// Which calendar view an address opens, and what that means for the panel it opens in. Split from
// `calendar.ts` because the boot panel and the loading chrome ask these questions, and they sit in
// the eager graph: `calendar.ts` carries the feed expansion and the month grid, and luxon behind
// both, none of which a placeholder can run.

/** The calendar's two views. Month is the default, so only `?view=week` is ever written. */
export type CalendarViewName = 'month' | 'week'

export const VIEW_PARAM = 'view'
// The Week's first day, when it is not today. Its own word rather than the `dates` filter, so the
// arrows never touch a range the visitor chose.
export const WEEK_PARAM = 'week'

export const calendarViewFromParams = (params: URLSearchParams): CalendarViewName =>
  params.get(VIEW_PARAM) === 'week' ? 'week' : 'month'

/** The same read from a location's raw query, for a caller holding `location.search`. */
export const calendarViewFromSearch = (search: string): CalendarViewName =>
  calendarViewFromParams(new URLSearchParams(search))

/**
 * Whether the calendar on top fills the widget rather than the 352px panel: its Month, above the
 * wide crossing (#331). Its Week is one column and keeps the panel. The drawer's size, the boot
 * panel standing in for it, and the calendar's own header row all read this.
 */
export const isCalendarFullWidth = (
  top: string | undefined,
  isWide: boolean,
  view: CalendarViewName,
): boolean => top === 'calendar' && isWide && view === 'month'

/** Writes the view onto `params`: `view=week` and its `week`, or neither for the Month. */
export const calendarViewToParams = (
  view: CalendarViewName,
  week: string | null,
  params: URLSearchParams,
): URLSearchParams => {
  if (view === 'week') params.set(VIEW_PARAM, 'week')
  else params.delete(VIEW_PARAM)
  if (view === 'week' && week) params.set(WEEK_PARAM, week)
  else params.delete(WEEK_PARAM)

  return params
}
