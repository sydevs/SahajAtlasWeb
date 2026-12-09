import { EventListItem } from '@/components/molecules/EventListItem'
import { List } from '@/components/molecules/List'
import { EventSlim } from '@/types'

export interface EventsListProps {
  events: EventSlim[]
  /**
   * The searched place, named in each card's distance line ("3.6 km from Brussels").
   * Read ONCE by the container and passed down rather than read per card: it comes from
   * `?q`, and a card that subscribes to the URL re-renders on every URL change (a filter, a
   * sort) no matter how well it's memoized. With the list paging to hundreds of rows that
   * is the difference between one re-render and hundreds.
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
