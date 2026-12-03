import { tv } from '@/styles/tv'

// The calendar's header layout, in a leaf of the view that OWNS it, because the loading chrome
// that stands in for that header has to lay out identically — a chrome drawing a different number
// of rows is a step under everything below it (#494, #565, #576). Both the view and
// `organisms/Skeleton` read these, so neither imports the other's internals.
// ⚠ Keep this module free of React, luxon and i18n: the boot panel reaches it through the
// Skeleton, so it sits in the eager graph (`Widget.standalone.test.ts`).

/** CalendarView's header band: Back and Filters, the place's name, then `calendarControls`. */
export const CALENDAR_HEADER = 'max-w-none flex-wrap items-center gap-x-3 gap-y-2'

/**
 * The view switch and the date between its arrows, in CalendarView's header and in the chrome that
 * stands for it — one definition, because a chrome drawing a different number of rows from the
 * header is a 40px step under everything below it (#494, #565, #576).
 *
 * The Month shares a row, which its twelve month names fit (#574). The Week takes a row each,
 * because nothing bounds a date range: `Intl.formatRange` writes BOTH years across a year
 * boundary whatever fields are asked for, so no format can be chosen that fits. Measured at the
 * 302px row of the 352px panel: the switch is 150.58px and the range runs 147.3px ("Jun 7 – 13")
 * to 254.75px ("Dec 29, 2027 – Jan 4, 2028"), so even the narrowest week overflows by 4px.
 */
export const calendarControls = tv({
  base: 'flex w-full gap-2',
  variants: { week: { true: 'flex-col items-start', false: 'flex-wrap items-center' } },
})
