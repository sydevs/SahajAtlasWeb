import type { Story, StoryDefault } from '@ladle/react'
import type { FixIntent, ListingDraft, ListingReport, ListingStep } from '@/lib/event-submission'
import type { EventSubmissionFormProps } from './EventSubmissionForm'

import { useState } from 'react'

// Not in the organisms barrel — it is reached only through the lazy submit view.
import { StorySection, StoryWrapper } from '../../ladle'

import { EventSubmissionForm } from './EventSubmissionForm'

import { EMPTY_REPORT, emptyDraft, eventToDraft, previewEvent } from '@/lib/event-submission'
import { EMPTY_SENDER } from '@/config/store'
import { mockEvent } from '@/mocks/events'

export default { title: 'Organisms' } satisfies StoryDefault

const context = {
  path: '/add',
  pageUrl: 'https://host.example/classes',
  locale: 'en',
  userAgent: 'Ladle',
}

const empty = emptyDraft('Europe/London', ['en'])

const filled: ListingDraft = {
  ...empty,
  address: {
    mapboxId: 'dXJuOm1ieGFkcjoxMjM0',
    label: '16 Ramsden Rd, London SW12 8QY, United Kingdom',
    street: '16 Ramsden Rd',
    postCode: 'SW12 8QY',
    city: 'London',
    country: 'GB',
    latitude: 51.4433,
    longitude: -0.1527,
    location: { placeId: 'dXJuOm1ieHBsYzpBUVRC' },
  },
  venueName: 'Balham Library',
  room: 'Upstairs hall',
  firstDate: '2026-12-03',
  startTime: '19:00',
  endTime: '20:30',
  repeats: 'weekly',
  weekdays: ['TH'],
  showContact: true,
  contactName: 'Ada',
  contactPhone: '+44 20 7946 0000',
  contactEmail: 'ada@example.org',
  description: 'A guided meditation for beginners. Bring a shawl.',
}

/** A self-contained panel: the story owns the draft its view would hold in the store. */
function Panel({
  initial,
  step: initialStep,
  correcting = false,
  width = 390,
  ...rest
}: Partial<EventSubmissionFormProps> & {
  initial: ListingDraft
  step: ListingStep
  /** A correction to the published mock class, opened as `initial`. */
  correcting?: boolean
  /** A phone's width by default: the panel's own width on one, where the weekday pills meet
   *  the 44px tap floor. */
  width?: number
}) {
  const [draft, setDraft] = useState(initial)
  const [step, setStep] = useState(initialStep)
  // The store's own rule, so a story walks the steps the way the view does.
  const [reviewed, setReviewed] = useState(initialStep === 'review')
  const [sent, setSent] = useState(rest.sent ?? false)
  const [sender, setSender] = useState(EMPTY_SENDER)
  const [report, setReport] = useState<ListingReport>(rest.report ?? EMPTY_REPORT)
  const [intent, setIntent] = useState<FixIntent | null>(rest.intent ?? null)
  const [distinct, setDistinct] = useState<number[]>([])
  const listing = previewEvent(draft, {
    path: '/add',
    title: draft.title || (correcting ? mockEvent.title : ''),
    base: correcting ? { event: mockEvent, draft: initial } : undefined,
  })
  const go = (next: ListingStep) => {
    setStep(next)
    if (next === 'review') setReviewed(true)
  }

  return (
    <div
      className="flex max-h-[640px] shrink-0 flex-col rounded-lg border border-divider bg-background"
      style={{ width }}
    >
      <EventSubmissionForm
        context={context}
        correction={correcting ? { event: mockEvent, baseDraft: initial } : undefined}
        languageOptions={['en', 'fr', 'de', 'hi']}
        {...rest}
        distinct={distinct}
        draft={draft}
        intent={intent}
        listing={listing}
        report={report}
        reviewed={reviewed}
        sender={sender}
        sent={sent}
        step={step}
        onAnswer={(next, at) => {
          setIntent(next)
          go(at)
        }}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onClose={() => setSent(false)}
        onDistinct={(ids) => setDistinct((current) => [...new Set([...current, ...ids])])}
        onReport={(patch) => setReport((current) => ({ ...current, ...patch }))}
        onSender={(patch) => setSender((current) => ({ ...current, ...patch }))}
        onSent={() => setSent(true)}
        onStep={go}
      />
    </div>
  )
}

const published = eventToDraft(mockEvent)

/**
 * The add-a-class and correction flow (#147): Place, Time, Details and Check, with the step bar.
 * A correction asks "What needs fixing?" first. Each panel here is live: Continue, the step bar
 * and Edit walk it the way the view does.
 */
export const Default: Story = () => (
  <StoryWrapper>
    <StorySection
      description="Each step of a new listing, before anything is entered."
      title="Empty"
    >
      <div className="flex flex-wrap gap-4">
        {(['where', 'when', 'details'] as const).map((step) => (
          <Panel key={step} initial={empty} step={step} />
        ))}
      </div>
    </StorySection>

    <StorySection
      description="The same steps filled in, and Check: every line with Edit, the empty website with Add."
      title="Filled"
    >
      <div className="flex flex-wrap gap-4">
        {(['where', 'when', 'details', 'review'] as const).map((step) => (
          <Panel key={step} initial={filled} step={step} />
        ))}
      </div>
    </StorySection>

    <StorySection
      description="A time in the room blocks Continue and says where the time goes. Press Continue to see it."
      title="Room holds the time"
    >
      <Panel initial={{ ...filled, room: 'Upstairs 7.30pm' }} step="where" />
    </StorySection>

    <StorySection
      description="An online class: a join link and the city it is hosted from, which places it in a region."
      title="Online"
    >
      <Panel
        initial={{ ...filled, eventType: 'online', address: null, onlineUrl: '' }}
        step="where"
      />
    </StorySection>

    <StorySection
      description="A correction opens on its six answers. Each opens only its own step; Check lists only what changed, as Was and Now with Undo."
      title="Correction"
    >
      <div className="flex flex-wrap gap-4">
        <Panel correcting initial={published} step="fix" />
        <Panel correcting initial={published} step="review" />
        <Panel
          correcting
          initial={published}
          intent="stopped"
          report={{ ...EMPTY_REPORT, stopped: true }}
          step="note"
        />
      </div>
    </StorySection>

    <StorySection
      description="A class at about the same place already meets at the same time. Naming it is a suggestion, not a stop: Send stays available, and “It’s a different class” takes the notice away."
      title="May already be listed"
    >
      <Panel
        duplicates={[{ id: 404, title: mockEvent.title, path: '/gb/london/404', event: mockEvent }]}
        initial={filled}
        step="review"
      />
    </StorySection>

    <StorySection
      description="Each refusal the intake can return renders its own sentence."
      title="Refused"
    >
      <div className="flex flex-wrap gap-4">
        {(['invalid_email', 'urls_not_allowed', 'unknown'] as const).map((code) => (
          <Panel key={code} initial={filled} initialRefusal={code} step="review" />
        ))}
      </div>
    </StorySection>

    <StorySection description="The receipt: our admins check it before it appears." title="Sent">
      <Panel sent initial={filled} step="review" />
    </StorySection>

    <StorySection
      description="A 390px and a 375px phone. The desktop panel is 352px, where a mouse needs no 44px tap floor."
      title="Widths"
    >
      <div className="flex flex-wrap gap-4">
        <Panel initial={filled} step="when" width={390} />
        <Panel initial={filled} step="when" width={375} />
      </div>
    </StorySection>
  </StoryWrapper>
)

Default.storyName = 'Event Submission Form'
