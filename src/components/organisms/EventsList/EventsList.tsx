import { EventListItem } from '@/components/molecules/EventListItem'
import { List } from '@/components/molecules/List'
import { EventSlim } from '@/types'

export interface EventsListProps {
  /** The classes to list, one card each, in the order given. */
  events: EventSlim[]
  /** The searched place, named in each card's distance line. Pass it down: a card must not read `?q`. */
  searchedPlace?: string
  /** Whether each card shows its distance, which means nothing when nothing was searched. */
  showDistance?: boolean
  /** The region the list is narrowed to, which each card's place line leaves out. */
  listedUnder?: number
}

// It stays free of the data and i18n graph, so a story can render it without booting the app's
// query client or i18n backend.
/**
 * The class cards of a results list, as presentation only: the classes pass in as props. Use
 * `DynamicEventsList` for the list that fetches by coordinates and pages itself.
 */
export function EventsList({
  events,
  listedUnder,
  searchedPlace,
  showDistance = true,
}: EventsListProps) {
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
