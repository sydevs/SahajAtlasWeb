import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { DateTime } from 'luxon'

import { dayHeadingParts } from './day-heading'

import { type CalendarEntry, entryTime } from '@/lib/shape'
import { Chip } from '@/components/atoms/Chip'
import { List, ListItem } from '@/components/molecules'
import { formatTimeRange } from '@/lib/time'

/**
 * One day of classes, as both the Week and the phone Month list it: the date in a band held at
 * the top while its classes scroll, then each class in the widget's own list rows, its name and
 * then its time and town. An online class carries the same Online chip a class card does, since its
 * time is the visitor's own and would otherwise look wrong.
 */
/**
 * Where a day's heading sticks: the body's own top in a drawer, and inline the bottom of the
 * calendar's controls, which stick there too (`CalendarView`).
 */
export const DayHeadingTop = createContext<string | undefined>(undefined)

export function DayClasses({
  day,
  entries,
  locale,
  counted = false,
  live = false,
}: {
  day: string
  entries: readonly CalendarEntry[]
  locale: string
  /** Says how many classes the day holds beside the date, where no list says it already. */
  counted?: boolean
  /** Announces the heading as it changes, where the visitor changes the day from a grid. */
  live?: boolean
}) {
  const { t } = useTranslation()
  const top = useContext(DayHeadingTop)
  const { heading, note } = dayHeadingParts(DateTime.fromISO(day), {
    count: counted ? entries.length : 0,
    locale,
    t,
  })

  return (
    <section aria-labelledby={`day-${day}`}>
      <h3
        aria-live={live ? 'polite' : undefined}
        className="sticky top-0 z-[1] flex items-baseline gap-2 bg-gray-3 px-gutter py-2 text-sm font-semibold text-gray-12"
        id={`day-${day}`}
        style={top ? { top } : undefined}
      >
        {heading}
        {note && <span className="font-normal text-gray-11">{note}</span>}
      </h3>
      {entries.length ? (
        <List>
          {entries.map((entry) => (
            <ListItem
              key={entry.id}
              description={[
                formatTimeRange(entryTime(entry.start), entryTime(entry.end), locale),
                entry.place,
              ]
                .filter(Boolean)
                .join(' · ')}
              href={entry.path}
              label={entry.name}
              tag={entry.online ? <Chip>{t('common.format.online')}</Chip> : undefined}
            />
          ))}
        </List>
      ) : (
        <p className="px-gutter py-4 text-sm text-gray-11">{t('calendar.none')}</p>
      )}
    </section>
  )
}
