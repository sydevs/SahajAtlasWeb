import type { Story, StoryDefault } from '@ladle/react'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg } from '@/views/story-harness'
import type { Event } from '@/types'

import { NO_ERROR, ViewStory, placedEvent, stateControl } from '@/views/story-harness'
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

export default { title: 'Views' } satisfies StoryDefault

// EventView keys on `['event', id, locale]`. Each example is one resolver state,
// reusing the shared event fixtures.
const EXAMPLES: Record<string, Event> = {
  'In person': mockEvent,
  Minimal: mockEventMinimal,
  Online: { ...mockEvent, id: 301, eventType: 'online', languages: ['fr'] },
  Today: mockEventToday,
  Course: mockEventCourse,
  Ended: mockEventEnded,
  Inactive: mockEventInactive,
  // At capacity: no Register button — the facts stay normal (the
  // class still runs), and the slot becomes "This class is full" + "See nearby
  // events" + the contact helper.
  Full: mockEventFull,
  // Full AND meeting today: no chip, and the when line says "Today".
  'Full · today': mockEventFullToday,
  'External registration': {
    ...mockEvent,
    id: 302,
    registrationMode: 'external',
    externalRegistrationUrl: 'https://example.org/register',
  },
}

type ExampleKey = keyof typeof EXAMPLES

/**
 * EventView — the full event panel screen: header, facts, actions, Register, images, About.
 * Switch resolver states with the Example control. The State control instead runs any of them
 * into the drawer's fallback. The phone map sheet's pinned Register is the Expanded form in a
 * narrow window.
 *
 * "Not found · event" is the failure this view actually reaches. A link to an event the CMS no
 * longer serves gets a 404 from SahajCloud, and `classifyError` reads that status. It is a dead
 * end, not a malfunction, so it renders the empty-state register: a neutral note saying "that
 * event", not "that page", a working close control, somewhere real to go, and no retry — a dead
 * link fails identically every time.
 *
 * Each example renders at its own event path (`/united-kingdom/cambridge/<id>`), so the ladder
 * drops the dead id and offers **Cambridge**, the nearest ancestor the region tree still knows,
 * with nothing configured per error.
 */
export const Default: Story<{ example: ExampleKey; state: StoryFallbackArg }> = ({
  example,
  state,
}) => {
  const { locale } = useLocale()
  const event = EXAMPLES[example] ?? mockEvent

  return (
    <ViewStory
      example={example}
      path={event.path}
      seed={(client: QueryClient) =>
        client.setQueryData<Event>(eventQuery(event.id, locale).queryKey, placedEvent(event))
      }
      state={state}
    >
      <EventView basePath={event.path} id={event.id} />
    </ViewStory>
  )
}

Default.storyName = 'Event'
Default.args = { example: 'In person', state: NO_ERROR }
Default.argTypes = {
  example: {
    name: 'Example',
    options: Object.keys(EXAMPLES),
    control: { type: 'radio' },
    defaultValue: 'In person',
  },
  state: stateControl('Not found · event'),
}
