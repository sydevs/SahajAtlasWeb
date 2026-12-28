import type { DisplayableEvent } from '@/hooks/use-event-display'

import { useTranslation } from 'react-i18next'

import { EventWhen } from './EventWhen'
import { EventWhere } from './EventWhere'
import { Fact } from './Fact'

import { MeditateFigure } from '@/components/atoms/Icons'
import { tv } from '@/styles/tv'

const facts = tv({
  base: 'flex flex-col gap-2.5',
  variants: { wide: { true: 'gap-5' } },
})

export type EventFactsProps = {
  /** The class whose schedule and place the facts read. */
  event: DisplayableEvent
  /** The roomier treatment for a page-wide column, with the cost fact. */
  wide?: boolean
  className?: string
}

/**
 * The class page's when/where block: a calendar line, then the location with the address copyable,
 * and wide, a cost line. For one fact alone use `EventWhen` or `EventWhere`; a list card draws
 * them compact inside `EventCard`.
 */
export function EventFacts({ event, wide = false, className }: EventFactsProps) {
  const { t } = useTranslation()

  return (
    // `data-sheet-fold`: these facts end a class's key-facts stop (`foldHeight`).
    <div data-sheet-fold className={facts({ wide, className })}>
      <EventWhen event={event} wide={wide} />
      <EventWhere event={event} wide={wide} />
      {/* Every class is free, which a visitor deciding whether to come wants beside the rest. */}
      {wide && (
        <Fact wide icon={MeditateFigure} label={t('event.display.fact_cost')}>
          {t('event.display.fact_cost_free')}
        </Fact>
      )}
    </div>
  )
}
