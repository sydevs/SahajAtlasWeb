import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { Event } from '@/types'

import { LOADING, NO_ERROR, VIEW_META, ViewStory, placedEvent } from '@/views/story-harness'
import { EventView } from '@/views/EventView/EventView'
import { useLocale } from '@/hooks/use-locale'
import { eventQuery } from '@/config/api'
import { mockEvent, mockEventFull, mockEventInactive, mockEventMinimal } from '@/mocks/events'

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

/**
 * A weekly class at a venue: its pin on the map, the title, chips and facts, then Register and the
 * ways to act on it. Beside the inline map those sit under the map; on the expanded map's phone
 * sheet Register pins to the foot.
 */
export const InPerson = eventCase(mockEvent)

/** Only the fields a class must have: no image, no description, no contact. */
export const Minimal = eventCase(mockEventMinimal)

/**
 * An online class: no venue pin and no Directions. The map shows the class at its place's own
 * marker, and the facts say where it is hosted from.
 */
export const Online = eventCase({ ...mockEvent, id: 301, eventType: 'online', languages: ['fr'] })

/** An inactive listing: no Register anywhere, so no bar pins to the sheet, and Contact leads. */
export const Inactive = eventCase(mockEventInactive)

/**
 * At capacity. The facts stay as they are, since the class still runs, and the Register slot
 * becomes "This class is full" with nearby events and the contact helper.
 */
export const Full = eventCase(mockEventFull)

/**
 * Opened from the post-event email's "Yes, it took place" link (`?feedback=confirmed`): a thank-you
 * above Register, with a way on to nearby classes and an X that removes it.
 */
export const ConfirmedByEmail: Story = {
  ...eventCase({ ...mockEvent, id: 302 }),
  // The view reads the answer off the page's own address, once, as it mounts.
  beforeEach: () => {
    const url = new URL(window.location.href)

    url.searchParams.set('feedback', 'confirmed')
    window.history.replaceState(window.history.state, '', url)
  },
}

/**
 * A link to a class SahajCloud no longer serves. A dead end, not a malfunction: a neutral note, a
 * working close control and somewhere real to go, with no retry, since a dead link fails the same
 * way twice.
 */
export const NotFound = eventCase(mockEvent, 'Not found · event')

/** The drawer's own chrome while the class is still being read. */
export const Loading = eventCase(mockEvent, LOADING)
