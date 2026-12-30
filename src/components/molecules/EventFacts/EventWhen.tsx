import type { DisplayableEvent } from '@/hooks/use-event-display'

import { useTranslation } from 'react-i18next'
import { CalendarDays } from 'lucide-react'

import { Fact } from './Fact'

import { useEventDisplay } from '@/hooks/use-event-display'

export type EventWhenProps = {
  /** The class whose schedule the fact reads. */
  event: DisplayableEvent
  /** Draws the list card's small line of text instead of the class page's fact. */
  compact?: boolean
  /** The roomier look for a page-wide column. Not with `compact`. */
  wide?: boolean
  /** Leaves out the faded second line, above a form that asks for the date. */
  plain?: boolean
}

/**
 * The calendar fact: the repeat pattern and the time, with a muted detail below. The class page,
 * the list card and the add-a-class read-backs all draw it, so a class's when never diverges
 * (issue #52). What each surface says is `surfaceView`'s decision; this only renders it.
 */
export function EventWhen({ event, compact = false, wide = false, plain = false }: EventWhenProps) {
  const { t } = useTranslation()
  const { primary, time, detail } = useEventDisplay(event).surfaces[compact ? 'card' : 'page'].when
  // The class page gives the pattern and the time a line each; a card keeps them on one.
  const lines = !compact && primary && time

  return (
    <Fact
      compact={compact}
      icon={CalendarDays}
      label={t('event.display.fact_time')}
      stacked={Boolean(lines)}
      subtext={plain ? undefined : detail}
      wide={wide}
    >
      {lines ? (
        <>
          <div>{primary}</div>
          <div>{time}</div>
        </>
      ) : (
        [primary, time].filter(Boolean).join(' · ')
      )}
    </Fact>
  )
}
