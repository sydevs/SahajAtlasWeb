import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { Event } from '@/types'

import { LOADING, NO_ERROR, VIEW_META, ViewStory, placedEvent } from '@/views/story-harness'
import { EventView } from '@/views/EventView/EventView'
import { useLocale } from '@/hooks/use-locale'
import { eventQuery } from '@/config/api'
import {
  mockEvent,
  mockEventCourse,
  mockEventEnded,
  mockEventFull,
  mockEventFullToday,
  mockEventInactive,
  mockEventMinimal,
  mockEventToday,
} from '@/mocks/events'

const meta = { component: EventView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// EventView keys on `['event', id, locale]`, so each case seeds one class at its own path: the
// not-found ladder walks that path, and offers the class's own city.
function EventCase({
  event,
  state,
  surface,
}: ViewArgs & { event: Event; state: StoryFallbackArg }) {
  const { locale } = useLocale()

  return (
    <ViewStory
      example={String(event.id)}
      path={event.path}
      seed={(client: QueryClient) =>
        client.setQueryData<Event>(eventQuery(event.id, locale).queryKey, placedEvent(event))
      }
      state={state}
      surface={surface}
    >
      <EventView basePath={event.path} id={event.id} />
    </ViewStory>
  )
}

const eventCase = (event: Event, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: (args) => <EventCase {...args} event={event} state={state} />,
})

export const InPerson = eventCase(mockEvent)

/** Only the fields a class must have: no image, no description, no contact. */
export const Minimal = eventCase(mockEventMinimal)

export const Online = eventCase({ ...mockEvent, id: 301, eventType: 'online', languages: ['fr'] })

/** Meeting today: the when line says "Today". */
export const Today = eventCase(mockEventToday)

export const Course = eventCase(mockEventCourse)

/** The last session has passed, reached from an old link. */
export const Ended = eventCase(mockEventEnded)

export const Inactive = eventCase(mockEventInactive)

/**
 * At capacity. The facts stay as they are, since the class still runs, and the Register slot
 * becomes "This class is full" with nearby events and the contact helper.
 */
export const Full = eventCase(mockEventFull)

/** Full and meeting today: no chip, and the when line says "Today". */
export const FullToday = eventCase(mockEventFullToday)

export const ExternalRegistration = eventCase({
  ...mockEvent,
  id: 302,
  registrationMode: 'external',
  externalRegistrationUrl: 'https://example.org/register',
})

/**
 * A link to a class SahajCloud no longer serves. A dead end, not a malfunction: a neutral note, a
 * working close control and somewhere real to go, with no retry, since a dead link fails the same
 * way twice.
 */
export const NotFound = eventCase(mockEvent, 'Not found · event')

/** The drawer's own chrome while the class is still being read. */
export const Loading = eventCase(mockEvent, LOADING)
