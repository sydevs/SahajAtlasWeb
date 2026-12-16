import type { Story, StoryDefault } from '@ladle/react'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg } from '@/views/story-harness'
import type { Event } from '@/types'

import { NO_ERROR, ViewStory, placedEvent, stateControl } from '@/views/story-harness'
import { RegistrationView } from '@/views/RegistrationView/RegistrationView'
import { useLocale } from '@/hooks/use-locale'
import { eventQuery } from '@/config/api'
import { mockEvent, mockEventFull } from '@/mocks/events'

export default { title: 'Views' } satisfies StoryDefault

// RegistrationView resolves its event from the path (`useEventFromPath` →
// `['event', id, locale]`), so each example seeds that key for the path's terminal id.
// `Confirmation` starts the native form on its post-submit thank-you screen.
const EXAMPLES: Record<string, { event: Event; initialSubmitted?: boolean }> = {
  'Native form': { event: mockEvent },
  // The banner the event panel also carries. This route is deep-linkable, so it repeats
  // here rather than relying on the panel a registrant may never have passed through.
  Unverified: { event: { ...mockEvent, id: 315, verificationStage: 'unverified' } },
  Confirmation: { event: { ...mockEvent, id: 313 }, initialSubmitted: true },
  // The route is deep-linkable, so a full event must render its state message here, not an
  // operative form — the CMS refuses it server-side too. It goes through the shared
  // `FallbackPanel`, whose next step is a PERSON. This event carries `contactPhone`, so it
  // leads with the organiser's number.
  Full: { event: mockEventFull },
  // The same state with nobody to call — the branch that proves the fallback. With no
  // contact on the event, `visibleActions` swaps the number for the recovery ladder. So a
  // viewer who cannot join THIS class is still pointed at another one nearby.
  'Full · no contact': { event: { ...mockEventFull, id: 314, contactPhone: null } },
  'External registration': {
    event: {
      ...mockEvent,
      id: 312,
      registrationMode: 'external',
      externalRegistrationUrl: 'https://example.org/register',
    },
  },
}

type ExampleKey = keyof typeof EXAMPLES

// The region the mock events sit under. Each example's event path is rebuilt from it plus
// that example's OWN id — the fixtures are spreads of `mockEvent`, so they all carry its
// path, and reusing it directly would resolve every case to event 101.
const EVENT_PARENT = mockEvent.path.slice(0, mockEvent.path.lastIndexOf('/'))

/**
 * RegistrationView — the registration drawer screen: the event summary card over the form, or the
 * link-out CTA for an externally-registered event, plus the post-submit confirmation.
 *
 * **Not found · event** is the dead link this route can produce — a registration path over an event
 * the CMS no longer serves — and the load-bearing recovery case. `parentOf` would answer with the
 * event path that just 404'd, making the recovery from a dead link the same dead link, so the
 * ladder drops the failing entry and offers **Cambridge** instead. There is deliberately no second
 * dead-link option: a hand-typed `/register` whose parent is a region reaches the same boundary at
 * the same path and renders the same screen, and `report.test.ts` covers both branches directly.
 */
export const Default: Story<{ example: ExampleKey; state: StoryFallbackArg }> = ({
  example,
  state,
}) => {
  const { locale } = useLocale()
  const { event, initialSubmitted } = EXAMPLES[example] ?? EXAMPLES['Native form']
  const eventPath = `${EVENT_PARENT}/${event.id}`

  return (
    <ViewStory
      example={example}
      path={`${eventPath}/register`}
      seed={(client: QueryClient) =>
        client.setQueryData<Event>(eventQuery(event.id, locale).queryKey, placedEvent(event))
      }
      state={state}
    >
      <RegistrationView eventPath={eventPath} initialSubmitted={initialSubmitted} />
    </ViewStory>
  )
}

Default.storyName = 'Registration'
Default.args = { example: 'Native form', state: NO_ERROR }
Default.argTypes = {
  example: {
    name: 'Example',
    options: Object.keys(EXAMPLES),
    control: { type: 'radio' },
    defaultValue: 'Native form',
  },
  state: stateControl('Not found · event'),
}
