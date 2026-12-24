import type { ReactNode } from 'react'
import type { EventDisplayStrings } from '@/hooks/use-event-display'
import type { Event, EventSlim } from '@/types'

import { useTranslation } from 'react-i18next'

import { tv } from '@/styles/tv'
import { Chip } from '@/components/atoms/Chip'
import { EventChips } from '@/components/molecules/EventChips'
import { EventFacts } from '@/components/molecules/EventFacts'

const summary = tv({
  slots: {
    base: 'flex min-w-0 flex-col gap-1',
    title: 'text-lg',
    // Inline in the title, so no 44px touch floor: the tag is a label, not a control.
    // ⚠ `inline`, not the chip's `inline-flex`: Safari's line clamp draws "…" after an atomic box
    // that ends the last line, though nothing was cut. `whitespace-nowrap` keeps a two-word label
    // from breaking across lines now that it flows as text.
    online: 'ms-2 inline align-middle whitespace-nowrap',
  },
  variants: {
    // A list clamps the title to keep rows even. A boxed summary is the one class on screen, so
    // it shows the whole name.
    boxed: {
      true: { base: 'rounded-lg border border-divider bg-gray-2 p-3' },
      false: { title: 'line-clamp-2' },
    },
  },
})

export type EventSummaryProps = {
  /** The class to summarise, as the trimmed list read or the full document. */
  event: EventSlim | Event
  /** The parent's `useEventDisplay(event)`, shared with the summary's facts and chips. */
  strings: EventDisplayStrings
  /** Distance from the searched place, faded under the address. */
  distance?: ReactNode
  /** Drops the facts' faded second lines, above a form that asks for the date. */
  hideSubtext?: boolean
  /** Draws the tinted box and the whole title, as on the Register and confirmation panels. */
  boxed?: boolean
  className?: string
}

/**
 * A class at a glance: its title (with the Online tag), when and where, and the triage chips.
 * The list card renders it inside its link, and the Register and confirmation panels
 * render it boxed at their top, so a class reads the same wherever it is acted on. To list a class
 * as a tappable row, use `EventListItem`, which wraps this.
 */
export function EventSummary({
  event,
  strings,
  distance,
  hideSubtext = false,
  boxed = false,
  className,
}: EventSummaryProps) {
  const { t } = useTranslation()
  const slots = summary({ boxed })

  return (
    <div className={slots.base({ className })}>
      <div className={slots.title()}>
        {event.title}
        {strings.display.online && (
          <Chip className={slots.online()}>{t('common.format.online')}</Chip>
        )}
      </div>
      <EventFacts
        className="mt-0.5 mb-1"
        distance={distance}
        hideSubtext={hideSubtext}
        strings={strings}
        surface="card"
      />
      <EventChips className="mt-1" languages={event.languages} strings={strings} surface="card" />
    </div>
  )
}
