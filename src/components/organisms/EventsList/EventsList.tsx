import { EventListItem } from '@/components/molecules/EventListItem'
import { List } from '@/components/molecules/List'
import { EventSlim } from '@/types'

export interface EventsListProps {
  events: EventSlim[]
  /**
   * The searched place, named in each card's distance line ("3.6 km from Brussels").
   * Read ONCE by the container and passed down: a card that subscribed to `?q` would
   * re-render on every URL change, and router context bypasses `memo` entirely.
   */
  searchedPlace?: string
  /** False when nothing was searched, so a card's distance would be from nowhere in particular. */
  showDistance?: boolean
  /** The region the list is narrowed to: each row's place line leaves out it and those above it. */
  listedUnder?: number
}

// This is the presentational list: events pass in via props, one card each.
// It stays free of the data and i18n graph — its network-bound container is
// DynamicEventsList — so a story can render it without booting the app's
// query client or i18n backend.
export function EventsList({ events, listedUnder, searchedPlace, showDistance }: EventsListProps) {
  return (
    <List>
      {events.map((event) => (
        <EventListItem
          key={event.id}
          event={event}
          listedUnder={listedUnder}
          searchedPlace={searchedPlace}
          showDistance={showDistance}
        />
      ))}
    </List>
  )
}
