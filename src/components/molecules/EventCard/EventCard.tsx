import type { ReactNode } from 'react'
import type { Event, EventSlim } from '@/types'

import { memo, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/components/atoms/Chip'
import { EventChips } from '@/components/molecules/EventChips'
import { EventWhen, EventWhere } from '@/components/molecules/EventFacts'
import { ListRow } from '@/components/molecules/List/List'
import { useEventDisplay } from '@/hooks/use-event-display'
import { useLocale } from '@/hooks/use-locale'
import { useMapController } from '@/hooks/use-map-controller'
import { useHoverPrefetch } from '@/hooks/use-prefetch-event'
import { formatDistance } from '@/lib'
import { tv } from '@/styles/tv'

const card = tv({
  slots: {
    base: 'flex min-w-0 flex-col gap-1',
    title: 'text-lg',
    facts: 'mt-0.5 mb-1 flex flex-col gap-1.5',
    // Inline in the title, so no 44px touch floor: the tag is a label, not a control.
    // ⚠ `inline`, not the chip's `inline-flex`: Safari's line clamp draws "…" after an atomic box
    // that ends the last line, though nothing was cut. `whitespace-nowrap` keeps a two-word label
    // from breaking across lines now that it flows as text.
    online: 'ms-2 inline align-middle whitespace-nowrap',
  },
  variants: {
    // A list clamps the title to keep rows even. A boxed card is the one class on screen, so it
    // shows the whole name.
    boxed: {
      true: { base: 'rounded-lg border border-divider bg-gray-2 p-3' },
      false: { title: 'line-clamp-2' },
    },
  },
})

export type EventCardProps = {
  /** The class to show: the trimmed read the results feed carries, or the full document boxed. */
  event: EventSlim | Event
  /**
   * The searched place, named in the distance line a class carrying a `distance` gets. Passed in, not read from `?q`: subscribing
   * every card to the URL re-renders the whole list on every URL change, which defeats the memo
   * below (see `EventsList`).
   */
  searchedPlace?: string
  /** The region whose page lists the card, left out of its place line along with those above. */
  listedUnder?: number
  /** Draws a static tinted box with the whole title and no faded lines, as on the Register panel. */
  boxed?: boolean
  className?: string
}

// Below this, the distance stops being decision-useful. Everything in the searched town is
// "close", and a line on every card becomes noise. This compares in km, regardless of the unit
// the locale renders it in.
const MIN_DISTANCE_KM = 5

type BodyProps = {
  event: EventSlim | Event
  distance?: ReactNode
  listedUnder?: number
  boxed?: boolean
  className?: string
}

// One resolve per card, shared by its lines and chips (#505).
function Body({ event, boxed = false, distance, listedUnder, className }: BodyProps) {
  const { t } = useTranslation()
  const strings = useEventDisplay(event, listedUnder)
  const slots = card({ boxed })
  const { languages, type, today } = strings.surfaces.card

  return (
    <div className={slots.base({ className })}>
      <div className={slots.title()}>
        {event.title}
        {strings.display.online && (
          <Chip className={slots.online()}>{t('common.format.online')}</Chip>
        )}
      </div>
      <div className={slots.facts()}>
        <EventWhen compact event={event} plain={boxed} />
        <EventWhere
          compact
          distance={distance}
          event={event}
          listedUnder={listedUnder}
          plain={boxed}
        />
      </div>
      <EventChips className="mt-1" languages={languages} today={today} type={type ?? undefined} />
    </div>
  )
}

// Its Link stays hookable for pin highlight (#44).
function Row({
  event,
  searchedPlace,
  listedUnder,
}: Pick<EventCardProps, 'searchedPlace' | 'listedUnder'> & { event: EventSlim }) {
  const { t } = useTranslation()
  const { formatLocale, formatRegion } = useLocale()
  const { highlightEvent } = useMapController()
  const prefetch = useHoverPrefetch()

  // The unmount cleanup clears a lingering highlight when the card unmounts mid-hover — clicking
  // through before the pointer leaves. It calls through a ref so the effect stays mount-once:
  // `highlightEvent`'s identity changes when a breakpoint-driven map-padding update rebuilds the
  // controller, and depending on it directly would re-run the cleanup mid-hover.
  const highlightRef = useRef(highlightEvent)

  highlightRef.current = highlightEvent
  useEffect(() => () => highlightRef.current(null), [])

  // Distance from the SEARCHED location, never the device's, so it names the place when it knows
  // it: "3.6 km from Brussels". "away" would imply "from you" and mislead the moment someone
  // searches a city they are not in. The precise reference point stays in the accessible label
  // either way.
  const distance =
    event.distance !== undefined && event.distance >= MIN_DISTANCE_KM
      ? formatDistance(event.distance, formatLocale, formatRegion)
      : null
  const distanceText = distance
    ? searchedPlace
      ? t('search.results.distance_from_place', { distance, place: searchedPlace })
      : t('search.results.distance_away', { distance })
    : null
  const distanceLabel = distance
    ? t('search.results.distance_from_search', { distance })
    : undefined

  // Hover or focus warms the detail query, so opening it becomes a cache hit. The highlight is
  // immediate — a local paint, and lagging it would make the map feel unresponsive — while the
  // warm waits out a dwell in the shared gate, or dragging the cursor down a paged-out list would
  // fire one `GET /events/:id` per row crossed. `deactivate` is what makes the dwell real.
  const activate = () => {
    highlightEvent(event)
    prefetch.enter(event.id)
  }

  const deactivate = () => {
    highlightEvent(null)
    prefetch.leave(event.id)
  }

  // `data-event-row` marks the row's focusable element, so DynamicEventsList can move focus onto
  // the first newly revealed card when a "show more" press unmounts its button. An explicit hook
  // rather than a structural `li > a` query, which would break the day a card grows a second
  // anchor.
  return (
    <ListRow
      data-event-row
      className="py-4"
      href={event.path}
      onBlur={deactivate}
      onFocus={activate}
      onMouseEnter={activate}
      onMouseLeave={deactivate}
    >
      {/* `min-w-0` (inside the body) lets a truncating chip or an unbroken title shrink instead
          of pushing the chevron out. */}
      <Body
        className="flex-1"
        distance={
          distanceText && (
            <span aria-label={distanceLabel} title={distanceLabel}>
              {distanceText}
            </span>
          )
        }
        event={event}
        listedUnder={listedUnder}
      />
    </ListRow>
  )
}

function EventCardImpl({ boxed = false, className, event, ...row }: EventCardProps) {
  // A list row is always the feed's slim read, the one the map highlights and the distance sits on.
  return boxed ? (
    <Body boxed className={className} event={event} />
  ) : (
    <Row {...row} event={event as EventSlim} />
  )
}

/**
 * A class at a glance: its title (with the Online tag), when and where, and the triage chips.
 * In a `List` it is the tappable row, ending in the same chevron as a place row (for a place, use
 * `ListItem`). `boxed` is the static, unlinked box the Register and confirmation panels carry at
 * their top, so a class reads the same wherever it is acted on.
 *
 * **Memoized** — the only `memo` in the repo. The results list GROWS as it pages and each card
 * runs a dozen-odd hooks. `event` references stay stable across a reveal, so only the new page does
 * work (`MAX_REVEAL` in `lib/shape/reveal.ts`).
 */
export const EventCard = memo(EventCardImpl)
