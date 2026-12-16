import { memo, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ListRow } from '@/components/molecules/List/List'
import { useEventDisplay } from '@/hooks/use-event-display'
import { useLocale } from '@/hooks/use-locale'
import { useMapController } from '@/hooks/use-map-controller'
import { useHoverPrefetch } from '@/hooks/use-prefetch-event'
import { formatDistance } from '@/lib'
import { isOnline } from '@/lib/shape'
import { EventSummary } from '@/components/molecules/EventSummary'
import { EventSlim } from '@/types'

export interface EventListItemProps {
  event: EventSlim
  /**
   * The searched place, for the distance line. This is passed in, instead
   * of read from `?q` here. Subscribing every card to the URL re-renders
   * the whole list on every URL change, which defeats the memo below (see
   * `EventsList`).
   */
  searchedPlace?: string
  /**
   * Whether the distance means anything (default `true`). With no searched place, results are
   * still measured from somewhere — the middle of the map — and a "5,652 km away" read as "from
   * you".
   */
  showDistance?: boolean
  /** The region whose page lists the card: its place line leaves out it and those above it. */
  listedUnder?: number
}

// Below this, the distance stops being decision-useful. Everything in the
// searched town is "close", and a line on every card becomes noise. This
// compares in km, regardless of the unit the locale renders it in.
const MIN_DISTANCE_KM = 5

/**
 * The list card: the shared EventSummary — the title with its Online tag, recurrence and time, the
 * place with its distance faded below (or the online hosted-from line), then the chips. The facts
 * carry the distance, not a chip. It is a ListRow, so it ends in the same chevron as a place row
 * and a class looks as tappable as a place; its Link stays hookable for pin highlight (#44).
 */
function EventListItemImpl({
  event,
  searchedPlace,
  showDistance = true,
  listedUnder,
}: EventListItemProps) {
  const { t } = useTranslation()
  // One resolve per card, shared by its facts and chips (#505).
  const strings = useEventDisplay(event, listedUnder)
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

  const online = isOnline(event)

  // Distance from the SEARCHED location, never the device's, so it names the place when it knows
  // it: "3.6 km from Brussels". "away" would imply "from you" and mislead the moment someone
  // searches a city they are not in. The precise reference point stays in the accessible label
  // either way.
  const distance =
    showDistance && !online && event.distance !== undefined && event.distance >= MIN_DISTANCE_KM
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
      {/* `min-w-0` (inside the summary) lets a truncating chip or an unbroken title shrink
          instead of pushing the chevron out. */}
      <EventSummary
        className="flex-1"
        distance={
          distanceText && (
            <span aria-label={distanceLabel} title={distanceLabel}>
              {distanceText}
            </span>
          )
        }
        event={event}
        strings={strings}
      />
    </ListRow>
  )
}

/**
 * **Memoized** — the only `memo` in the repo, so it needs a reason. The search results list GROWS
 * as it pages, re-rendering with an ever-longer `rows` array, and each card runs a dozen-odd
 * hooks. `event` references stay stable across a reveal, since sorting and slicing reuse the same
 * objects, so every already-read row bails out and only the new page does work. Without it, paging
 * to the reveal ceiling (`MAX_REVEAL` in `lib/shape/reveal.ts`, 400 rows) would re-render the rows
 * above on every press.
 */
export const EventListItem = memo(EventListItemImpl)
