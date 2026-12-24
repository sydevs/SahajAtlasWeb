import type { Meta, StoryObj } from '@storybook/react-vite'
import type { EventDetailsProps } from '@/components/organisms/EventDetails/EventDetails'

// Not in the organisms barrel: it loads lazily, so it is imported from its own files.
import { EventDetails } from '@/components/organisms/EventDetails/EventDetails'
import { EventHeader } from '@/components/organisms/EventDetails/EventHeader'
import { EventRegisterBar } from '@/components/organisms/EventDetails/EventRegister'
import { useEventDisplay } from '@/hooks/use-event-display'
import {
  mockEvent,
  mockEventCourse,
  mockEventEnded,
  mockEventInactive,
  mockEventStartedCourse,
  mockEventToday,
} from '@/mocks/events'

const meta = {
  component: EventDetails,
  args: { event: mockEvent, registerInline: true },
  // `strings` comes from a hook over the event and `basePath` from its id, so the panel makes both
  // and neither is a control.
  argTypes: {
    basePath: { control: false },
    children: { control: false },
    strings: { control: false },
  },
  // The full panel anatomy: the header (title) sits above the body, which EventView orders as
  // chips, facts, Register, actions, About, then images.
  render: ({ event, registerInline }) => <Panel event={event} registerInline={registerInline} />,
} satisfies Meta<typeof EventDetails>

export default meta

type Story = StoryObj<Omit<EventDetailsProps, 'basePath' | 'strings'>>

function Panel({ event, registerInline }: { event: typeof mockEvent; registerInline?: boolean }) {
  const strings = useEventDisplay(event)

  return (
    <div className="max-w-md border border-divider">
      <EventHeader title={event.title} />
      <EventDetails
        basePath={`/demo/${event.id}`}
        event={event}
        registerInline={registerInline}
        strings={strings}
      />
    </div>
  )
}

function RegisterBar({ event }: { event: typeof mockEvent }) {
  return (
    <EventRegisterBar
      basePath={`/demo/${event.id}`}
      event={event}
      strings={useEventDisplay(event)}
    />
  )
}

/** A recurring in-person weekly class. */
export const Default: Story = {}

/** An online class in French: converted times, a hosted-from line, no Directions. */
export const Online: Story = {
  args: { event: { ...mockEvent, id: 108, eventType: 'online', languages: ['fr'] } },
}

/**
 * The next session is later today: the when line says so, with no chip.
 */
export const Today: Story = { args: { event: mockEventToday } }

/**
 * A published listing no local coordinator has verified yet. The banner sits directly above
 * Register, so it is read with the decision to join. It is the class page's alone: the list card
 * and the map marker carry no mark.
 */
export const Unverified: Story = {
  args: { event: { ...mockEvent, id: 110, verificationStage: 'unverified' } },
}

/**
 * A class held only in German, read in English: SahajCloud names it with the auto-title, and About
 * says it is not offered in English before its description, marked German.
 */
export const NotOfferedInThisLanguage: Story = {
  args: {
    event: {
      ...mockEvent,
      id: 111,
      languages: ['de'],
      description: null,
      translationFallback: 'de',
    },
  },
}

/** A bounded course before its first session. */
export const Course: Story = { args: { event: mockEventCourse } }

/** A course that has started: registration is closed, with a contact-to-join-late helper. */
export const StartedCourse: Story = { args: { event: mockEventStartedCourse } }

/** An ended one-off, reached by a direct link: no actions, and See nearby is the way out. */
export const Ended: Story = { args: { event: mockEventEnded } }

/** An inactive class has no Register; Contact is the emphasized action. */
export const Inactive: Story = { args: { event: mockEventInactive } }

/**
 * Registration handled off-site: the call to action becomes a link out to the host's own page
 * rather than opening the app's registration drawer.
 */
export const ExternalRegistration: Story = {
  args: {
    event: {
      ...mockEvent,
      id: 109,
      title: 'Regional Retreat (external booking)',
      registrationMode: 'external',
      externalRegistrationUrl: 'https://example.org/register',
    },
  },
}

/**
 * Register alone, as the phone sheet's sticky footer renders it, over the panel with
 * `registerInline` off: the action row stays in the panel.
 */
export const RegisterInFooter: Story = {
  argTypes: { registerInline: { control: false } },
  render: ({ event }) => (
    <div className="flex max-w-md flex-col gap-4">
      <div className="border border-divider p-3">
        <RegisterBar event={event} />
      </div>
      <Panel event={event} registerInline={false} />
    </div>
  ),
}
