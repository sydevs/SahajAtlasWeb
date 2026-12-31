import type { CalendarEntry } from '@/lib/shape'

import { type KeyboardEvent, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { DateTime } from 'luxon'

import { DayClasses } from './EntryList'

import { Chip } from '@/components/atoms/Chip'
import { Link } from '@/components/atoms/Link'
import { useDirection } from '@/components/atoms/direction'
import { entriesByDay, entryTime, monthGrid, todayISO } from '@/lib/shape'
import { firstWeekday, formatLongDate, formatTimeRange, weekdayNames } from '@/lib/time'
import { tv } from '@/styles/tv'

// A desktop box fits this many classes; a busier day ends with "+ N classes".
const BOX_ENTRIES = 3
// A phone day shows a dot a class, up to this many.
const DOTS = 3

const dayNumber = tv({
  // A pill wider than it is tall, so today's highlight clears the phone grid's dots below it.
  base: 'inline-flex h-6 min-w-9 items-center justify-center rounded-full px-2 text-sm',
  variants: {
    today: {
      true: 'bg-primary-12 font-semibold text-white dark:bg-primary-9 dark:text-primary-foreground',
    },
    // Step 11 is the ramp's text step. Step 9 is a solid background colour, and axe reads it as a
    // contrast failure — on the days either side of the month, which only some grids carry.
    outside: { true: 'text-gray-11' },
  },
})

// An online class in the class card's own colour, an in-person one in the second. Whole class
// names, so Tailwind sees them.
const kindColor = (entry: CalendarEntry) => (entry.online ? 'primary' : 'secondary')
const DOT = { primary: 'bg-primary-9', secondary: 'bg-secondary-9' }
const PLUS = { primary: 'text-primary-9', secondary: 'text-secondary-9' }

// The day of the month, read off the `yyyy-MM-dd` it is.
const dayOfMonth = (day: string) => Number(day.slice(8))

/** The days of the month on screen, in weeks, with the weekday names over them. */
function useMonthGrid(focused: string, locale: string, region: string | undefined) {
  const month = focused.slice(0, 7)
  const start = firstWeekday(locale, region)
  const weeks = useMemo(() => monthGrid(month, start), [month, start])
  // Luxon names Monday first; the grid starts on the locale's own first day.
  const header = useMemo(() => {
    const names = weekdayNames(locale, 'short')

    return Array.from({ length: 7 }, (_, i) => names[(start - 1 + i) % 7])
  }, [locale, start])

  return { month, weeks, header }
}

type MonthViewProps = {
  entries: readonly CalendarEntry[]
  /** The day in view: its month, and on a phone the day whose classes are listed. */
  focused: string
  locale: string
  /** The visitor's own region, which decides the weekday a week starts on (`browserRegion`). */
  region: string | undefined
  wide: boolean
  onFocus: (day: string) => void
  /** A busy day's "+ N classes" opens the Week from that day. */
  onWeekFrom: (day: string) => void
}

/** The calendar's Month: boxes per day on a computer, dots and the chosen day's list on a phone. */
export function MonthView({ wide, entries, ...props }: MonthViewProps) {
  const byDay = useMemo(() => entriesByDay(entries), [entries])

  return wide ? <WideMonth byDay={byDay} {...props} /> : <PhoneMonth byDay={byDay} {...props} />
}

type GridProps = Omit<MonthViewProps, 'entries' | 'wide'> & {
  byDay: Map<string, CalendarEntry[]>
}

function WideMonth({ byDay, focused, locale, region, onWeekFrom }: GridProps) {
  const { t } = useTranslation()
  const { month, weeks, header } = useMonthGrid(focused, locale, region)
  const today = todayISO()

  return (
    <table className="w-full table-fixed">
      <thead>
        <tr>
          {header.map((name) => (
            <th key={name} className="pb-2 text-xs font-normal text-gray-11 uppercase" scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const classes = byDay.get(day) ?? []
              const hidden = classes.length - BOX_ENTRIES

              return (
                <td key={day} className="h-28 border-t border-divider px-1 pt-1 align-top">
                  <div className="mb-1 text-center">
                    <time
                      className={dayNumber({
                        today: day === today,
                        outside: !day.startsWith(month),
                      })}
                      dateTime={day}
                    >
                      {dayOfMonth(day)}
                    </time>
                  </div>
                  <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                    {classes.slice(0, hidden > 0 ? BOX_ENTRIES - 1 : BOX_ENTRIES).map((entry) => (
                      <li key={entry.id}>
                        <MonthBox entry={entry} locale={locale} />
                      </li>
                    ))}
                  </ul>
                  {hidden > 0 && (
                    <button
                      data-vaul-no-drag
                      className="mt-0.5 w-full rounded-lg px-1 text-start text-xs text-gray-11 focus-ring hover:bg-gray-3"
                      type="button"
                      onClick={() => onWeekFrom(day)}
                    >
                      {t('calendar.more', { count: hidden + 1 })}
                    </button>
                  )}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// A desktop box fits a time and one short word, and cut class names would read as a column of
// identical "Evening meditation", so the box says where and its name says what.
function MonthBox({ entry, locale }: { entry: CalendarEntry; locale: string }) {
  const { t } = useTranslation()
  const time = formatTimeRange(entryTime(entry.start), null, locale)
  // An online class is anywhere, so its box says so where an in-person one names its town.
  const where = entry.online ? t('common.format.online') : (entry.place ?? entry.name)
  const text = `${time} ${where}`
  const named = where !== entry.name

  return (
    <Link
      aria-label={named ? `${text}, ${entry.name}` : text}
      className="block rounded-lg focus-ring hover:opacity-hover"
      href={entry.path}
      title={named ? `${entry.name} · ${where}` : entry.name}
    >
      <Chip className="w-full" color={kindColor(entry)} variant="subtle">
        {text}
      </Chip>
    </Link>
  )
}

// Arrow keys move the chosen day, so the grid is one stop for Tab rather than forty-two.
// Right to left, the day on the left is the next one.
const STEPS = {
  ltr: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 },
  rtl: { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7 },
} satisfies Record<string, Record<string, number>>

function PhoneMonth({ byDay, focused, locale, region, onFocus }: GridProps) {
  const { t } = useTranslation()
  const steps: Partial<Record<string, number>> = STEPS[useDirection()]
  const grid = useRef<HTMLTableElement>(null)
  const { month, weeks, header } = useMonthGrid(focused, locale, region)
  const today = todayISO()
  // Named once a month: they do not change with the chosen day.
  const dayNames = useMemo(
    () => new Map(weeks.flat().map((day) => [day, formatLongDate(DateTime.fromISO(day), locale)])),
    [weeks, locale],
  )

  const move = (event: KeyboardEvent) => {
    const step = steps[event.key]

    if (!step) return
    event.preventDefault()

    const next = DateTime.fromISO(focused).plus({ days: step }).toISODate()

    // Nothing before today has classes, as the header's arrows already say.
    if (!next || next < today) return
    onFocus(next)
    // The chosen day's button is the grid's one stop; focus follows it once it has rendered,
    // which for a day in the next month is only after the grid has redrawn.
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus(),
    )
  }

  return (
    <>
      <table ref={grid} className="w-full table-fixed">
        <thead>
          <tr>
            {header.map((name) => (
              <th key={name} className="pb-1 text-xs font-normal text-gray-11" scope="col">
                {name.slice(0, 1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const dayClasses = byDay.get(day) ?? []
                const count = dayClasses.length
                const chosen = day === focused

                return (
                  <td key={day}>
                    <button
                      data-vaul-no-drag
                      aria-label={`${dayNames.get(day)}${count ? `, ${t('calendar.day_count', { count })}` : ''}`}
                      aria-pressed={chosen}
                      className={`mx-auto flex h-11 w-11 flex-col items-center justify-center gap-1 rounded-lg focus-ring ${chosen ? 'ring-2 ring-primary-9 ring-inset' : ''}`}
                      data-date={day}
                      tabIndex={chosen ? 0 : -1}
                      type="button"
                      onClick={() => onFocus(day)}
                      onKeyDown={move}
                    >
                      <span
                        className={dayNumber({
                          today: day === today,
                          outside: !day.startsWith(month),
                        })}
                      >
                        {dayOfMonth(day)}
                      </span>
                      {/* A dot a class, and past three a plus in the third's place. The row keeps
                          its height on a day with none. */}
                      <span aria-hidden className="flex h-1.5 items-center gap-0.5">
                        {dayClasses.slice(0, count > DOTS ? DOTS - 1 : DOTS).map((entry) => (
                          <span
                            key={entry.id}
                            className={`size-1.5 rounded-full ${DOT[kindColor(entry)]}`}
                          />
                        ))}
                        {count > DOTS && (
                          // Two bars the size of a dot, drawn rather than set in a font or an
                          // icon, so it is as crisp as the dots, in the colour of the last class
                          // it stands for.
                          <span
                            className={`relative size-1.5 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-current after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-current ${PLUS[kindColor(dayClasses[count - 1])]}`}
                          />
                        )}
                      </span>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="-mx-gutter mt-4">
        <DayClasses counted live day={focused} entries={byDay.get(focused) ?? []} locale={locale} />
      </div>
    </>
  )
}
