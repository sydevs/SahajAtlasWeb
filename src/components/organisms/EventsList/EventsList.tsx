import { EventCard } from '@/components/molecules/EventCard'
import { List } from '@/components/molecules/List'
import { EventSlim } from '@/types'

export interface EventsListProps {
  /** The classes to list, one card each, in the order given. One carrying a `distance` shows it. */
  events: EventSlim[]
  /** The searched place, named in each card's distance line. Pass it down: a card must not read `?q`. */
  searchedPlace?: string
  /** The region the list is narrowed to, which each card's place line leaves out. */
  listedUnder?: number
}

// It stays free of the data and i18n graph, so a story can render it without booting the app's
// query client or i18n backend.
/**
 * The class cards of a results list, as presentation only: the classes pass in as props. Use
 * `DynamicEventsList` for the list that fetches by coordinates and pages itself.
 */
export function EventsList({ events, listedUnder, searchedPlace }: EventsListProps) {
  return (
    <List>
      {events.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          listedUnder={listedUnder}
          searchedPlace={searchedPlace}
        />
      ))}
    </List>
  )
}
