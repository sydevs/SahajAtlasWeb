import type { Story, StoryDefault } from '@ladle/react'
import type { Event } from '@/types'

// The organisms barrel does not include EventDetails on purpose. It loads lazily
// (see organisms/index.ts). Import it from its co-located files instead.
import { StoryWrapper, StorySection } from '../../ladle'

import { EventDetails } from './EventDetails'
import { EventHeader } from './EventHeader'
import { EventRegisterBar } from './EventRegister'

import { useEventDisplay } from '@/hooks/use-event-display'
import {
  mockEvent,
  mockEventCourse,
  mockEventEnded,
  mockEventInactive,
  mockEventStartedCourse,
  mockEventToday,
} from '@/mocks/events'

export default { title: 'Organisms' } satisfies StoryDefault

// This shows the full panel anatomy. The header (title) sits above the body,
// which EventView orders as chips, facts, Register, actions, About, then images.
function SlotsPanel({ event }: { event: Event }) {
  const strings = useEventDisplay(event)

  return (
    <div className="w-[352px] border border-divider">
      <EventHeader title={event.title} />
      <EventDetails
        actions={<p className="text-sm text-gray-11">Nothing here can be acted on yet.</p>}
        basePath="/add"
        event={event}
        sectionTrailing={(section) => <span className="text-xs text-primary-11">{section}</span>}
        strings={strings}
      />
    </div>
  )
}

function Panel({ event, registerInline }: { event: Event; registerInline?: boolean }) {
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

// Register alone, as EventView's sticky footer pins it.
const RegisterBar = ({ event }: { event: Event }) => (
  <EventRegisterBar basePath={`/demo/${event.id}`} event={event} strings={useEventDisplay(event)} />
)

const external: Event = {
  ...mockEvent,
  id: 109,
  title: 'Regional Retreat (external booking)',
  registrationMode: 'external',
  externalRegistrationUrl: 'https://example.org/register',
}

/**
 * EventDetails is the redesigned event panel from issue #52. Facts appear as
 * plain text. Register is the only filled call-to-action. Secondary actions
 * appear as labeled tonal circles. Host-authored prose sits below the fold,
 * under "About".
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection description="A recurring in-person weekly class." title="In Person">
      <Panel event={mockEvent} />
    </StorySection>

    <StorySection
      description="An online event in French — converted times, hosted-from line, no Directions."
      title="Online"
    >
      <Panel event={{ ...mockEvent, id: 108, eventType: 'online', languages: ['fr'] }} />
    </StorySection>

    <StorySection
      description="Next session is later today — the when line says so, with no chip. Unreachable before the fixtures became clock-relative, since a far-future date always resolved to `upcoming`."
      title="Today"
    >
      <Panel event={mockEventToday} />
    </StorySection>

    <StorySection
      description="A published listing no local coordinator has verified yet. The banner sits directly above Register, so it is read with the decision to join. It is the event page's alone — the same event's list card carries no mark, and neither does its map marker."
      title="Unverified"
    >
      <Panel event={{ ...mockEvent, id: 110, verificationStage: 'unverified' }} />
    </StorySection>

    <StorySection description="A bounded course before its first session." title="Course">
      <Panel event={mockEventCourse} />
    </StorySection>

    <StorySection
      description="A started course — registration closed, contact-to-join-late helper."
      title="Started course"
    >
      <Panel event={mockEventStartedCourse} />
    </StorySection>

    <StorySection
      description="An ended one-off (direct links only) — no actions; See nearby is the way out."
      title="Ended"
    >
      <Panel event={mockEventEnded} />
    </StorySection>

    <StorySection
      description="An inactive event — no Register; Contact is the emphasized action."
      title="Inactive"
    >
      <Panel event={mockEventInactive} />
    </StorySection>

    <StorySection
      description="Registration handled off-site: the CTA becomes an external link out to the host's own page rather than opening our drawer."
      title="External registration"
    >
      <Panel event={external} />
    </StorySection>

    <StorySection
      description="Register alone, as the mobile sheet's sticky footer renders it. `registerInline={false}` is what the panel passes when Register is pinned to the footer; the action row stays in the panel."
      title="Register bar"
    >
      <div className="flex max-w-md flex-col gap-4">
        <div className="border border-divider p-3">
          <RegisterBar event={mockEvent} />
        </div>
        <Panel event={mockEvent} registerInline={false} />
      </div>
    </StorySection>

    <StorySection
      description="A caller showing something other than a published class composes the panel instead of switching it into a mode — the add-a-class listing (#147) is the one today. `actions` replaces the caveat, Register and the action row; `sectionTrailing` puts something at the end of each section's heading line."
      title="Slots"
    >
      <SlotsPanel event={mockEvent} />
    </StorySection>

    <div />
  </StoryWrapper>
)

Default.storyName = 'Event Details'
