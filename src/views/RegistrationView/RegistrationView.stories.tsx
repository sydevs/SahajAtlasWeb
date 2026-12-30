import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QueryClient } from '@tanstack/react-query'
import type { StoryFallbackArg, ViewArgs } from '@/views/story-harness'
import type { Event } from '@/types'

import { expect, userEvent, waitFor, within } from 'storybook/test'

import { LOADING, NO_ERROR, VIEW_META, ViewStory, placedEvent } from '@/views/story-harness'
import { RegistrationView } from '@/views/RegistrationView/RegistrationView'
import { useLocale } from '@/hooks/use-locale'
import { eventQuery } from '@/config/api'
import { mockEvent, mockEventFull } from '@/mocks/events'

const meta = { component: RegistrationView, ...VIEW_META, tags: ['!manifest'] } satisfies Meta

export default meta

type Story = StoryObj<ViewArgs>

// The region the mock events sit under. Each example's event path is rebuilt from it plus
// that example's OWN id — the fixtures are spreads of `mockEvent`, so they all carry its
// path, and reusing it directly would resolve every case to event 101.
const EVENT_PARENT = mockEvent.path.slice(0, mockEvent.path.lastIndexOf('/'))

// RegistrationView resolves its event from the path (`useEventFromPath` → `['event', id, locale]`),
// so each case seeds that key for the path's terminal id.
function RegistrationCase({
  event,
  state,
  surface,
}: ViewArgs & { event: Event; state: StoryFallbackArg }) {
  const { locale } = useLocale()
  const eventPath = `${EVENT_PARENT}/${event.id}`

  return (
    <ViewStory
      example={String(event.id)}
      path={`${eventPath}/register`}
      seed={(client: QueryClient) =>
        client.setQueryData<Event>(eventQuery(event.id, locale).queryKey, placedEvent(event))
      }
      state={state}
      surface={surface}
    >
      <RegistrationView eventPath={eventPath} />
    </ViewStory>
  )
}

const registrationCase = (event: Event, state: StoryFallbackArg = NO_ERROR): Story => ({
  render: ({ surface }) => <RegistrationCase event={event} state={state} surface={surface} />,
})

/** The class's summary above our own registration form, with Back to the class. */
export const NativeForm = registrationCase(mockEvent)

/**
 * The banner the event panel also carries. This route is deep-linkable, so it repeats here rather
 * than relying on a panel the registrant may never have passed through.
 */
export const Unverified = registrationCase({
  ...mockEvent,
  id: 315,
  verificationStage: 'unverified',
})

/** The native form on its post-submit thank-you screen, reached by registering. */
export const Confirmation: Story = {
  ...registrationCase({ ...mockEvent, id: 313 }),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body)

    await userEvent.type(await screen.findByLabelText('Your name'), 'Anna Novak')
    await userEvent.type(await screen.findByLabelText('Your email'), 'anna@example.com')

    const register = await screen.findByRole('button', { name: 'Register' })

    await waitFor(() => expect(register).toBeEnabled())
    await userEvent.click(register)
    await expect(await screen.findByText(/See you on/)).toBeVisible()
  },
}

/**
 * The route is deep-linkable, so a full event renders its state message here, not an operative
 * form (the CMS refuses it server-side too), through the shared `FallbackAlert`, whose next step is
 * a PERSON. This event carries `contactPhone`, so it leads with the organiser's number.
 */
export const Full = registrationCase(mockEventFull)

/**
 * The same state with nobody to call, the branch that proves the fallback: with no contact on the
 * event, `visibleActions` swaps the number for the recovery ladder, so a viewer who cannot join
 * THIS class is still pointed at another one nearby.
 */
export const FullNoContact = registrationCase({ ...mockEventFull, id: 314, contactPhone: null })

/** The class registers on another site, so the panel is one Register Now link out, with no form of ours. */
export const ExternalRegistration = registrationCase({
  ...mockEvent,
  id: 312,
  registrationMode: 'external',
  externalRegistrationUrl: 'https://example.org/register',
})

/**
 * A registration path over an event the CMS no longer serves, the load-bearing recovery case.
 * `parentOf` would answer with the event path that just 404'd, making the recovery the same dead
 * link, so the ladder drops the failing entry and offers **Cambridge** instead. A hand-typed
 * `/register` whose parent is a region reaches the same boundary and screen, which `report.test.ts`
 * covers directly.
 */
export const NotFoundEvent = registrationCase(mockEvent, 'Not found · event')

/** The header and Back are already there while the class loads under them. */
export const Loading = registrationCase(mockEvent, LOADING)
