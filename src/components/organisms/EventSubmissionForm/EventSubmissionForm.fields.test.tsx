import type { ListingDraft, ReportIntent } from '@/lib/event-submission'
import type { ReactElement } from 'react'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { CheckStep } from './CheckStep'
import { DetailsStep } from './DetailsStep'
import { NoteStep } from './FixStep'
import { PlaceStep } from './PlaceStep'
import { TimeStep } from './TimeStep'

import { userSubmissionValueMax } from '@/config/api/mutate'
import { EMPTY_SENDER } from '@/config/store'
import { EMPTY_REPORT, emptyDraft, previewEvent } from '@/lib/event-submission'
import { createListingChecks } from '@/lib/listing-checks/checks'

vi.mock('@mapbox/search-js-react', () => ({ Geocoder: () => null }))
vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({}) }))

// Every field the form shows is needed unless its label says "(optional)" — and the validation
// must agree, or the label tells the visitor something false. So each step renders with every
// field it can show left blank, beside the errors its own validation raises for that blank: a
// field with no marker must be refused, and a field marked optional must not be.

/** Choices that always hold an answer, so a blank cannot reach them. */
const ALWAYS_ANSWERED = new Set(['submit-type', 'submit-repeats', 'submit-last-known'])

/** Each field's caption, by the id its error is keyed on, and whether it says "(optional)". */
const fieldsOf = (html: string) =>
  [
    ...html.matchAll(/<label class="text-sm font-medium" for="([^"]+)">(.*?)<\/label>/g),
    ...html.matchAll(
      /<legend class="mb-1 text-sm font-medium" id="([^"]+)-label">(.*?)<\/legend>/g,
    ),
  ].map(([, key, caption]) => ({ key, optional: caption.includes('(optional)') }))

const expectParity = (
  ui: ReactElement,
  // `answered`: needed fields the case fills in, so another field can show — skipped below.
  expected: { required: string[]; optional: string[]; answered?: string[] },
) => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  )
  const fields = fieldsOf(html)

  // The cases below must reach every field they name, or the parity is checked on nothing.
  expect(fields.map(({ key }) => key).sort()).toEqual(
    [...expected.required, ...expected.optional, ...(expected.answered ?? []), ...ALWAYS_ANSWERED]
      .filter((key) => html.includes(`"${key}`))
      .sort(),
  )

  for (const { key, optional } of fields) {
    if (ALWAYS_ANSWERED.has(key) || expected.answered?.includes(key)) continue
    const refused = html.includes(`id="${key}-error"`)

    expect({ key, optional, refused }).toEqual({
      key,
      optional: expected.optional.includes(key),
      refused: !optional,
    })
  }
}

const ZONE = 'Europe/London'
const blank = (patch: Partial<ListingDraft> = {}): ListingDraft => ({
  ...emptyDraft(ZONE),
  ...patch,
})
const listingOf = (draft: ListingDraft) => previewEvent(draft, { path: '/add', title: '' })
const noop = () => {}
const checks = createListingChecks({ locale: 'en', freeWords: [] })
const stepErrors = (step: 'where' | 'when' | 'details', draft: ListingDraft, base?: ListingDraft) =>
  checks.step(step, draft, base)
const { isEmail } = checks
const reportErrors = checks.report

const place = (draft: ListingDraft, base?: ListingDraft) => (
  <PlaceStep
    checks={checks}
    draft={draft}
    errors={stepErrors('where', draft, base)}
    keepsLink={base?.eventType === 'online'}
    listing={listingOf(draft)}
    onChange={noop}
    onPick={() => noop}
  />
)

describe('needed or optional, and the validation agrees — Place', () => {
  it('in person: the address is needed; the building and the room are not', () => {
    expectParity(place(blank({ eventType: 'offline' })), {
      required: ['submit-address'],
      optional: ['submit-venue-name', 'submit-room'],
    })
  })

  it('online: the join link and the city are needed', () => {
    expectParity(place(blank({ eventType: 'online' })), {
      required: ['submit-online-url', 'submit-city'],
      optional: [],
    })
  })

  it('a class already online keeps its link when the field is left blank', () => {
    const base = blank({ eventType: 'online' })

    expectParity(place(blank({ eventType: 'online' }), base), {
      required: ['submit-city'],
      optional: ['submit-online-url'],
    })
  })
})

describe('needed or optional, and the validation agrees — Time', () => {
  const time = (draft: ListingDraft) => (
    <TimeStep
      correction={false}
      draft={draft}
      errors={stepErrors('when', draft)}
      listing={listingOf(draft)}
      onChange={noop}
    />
  )
  const blankTimes = { firstDate: '', startTime: '', endTime: '', endDate: '', weekdays: [] }

  // A weekly first date waits for a day, as it is picked from the dates that day falls on; the
  // monthly case below holds it as needed.
  it('weekly: the day and the start are needed; the length is not', () => {
    expectParity(time(blank({ ...blankTimes, repeats: 'weekly' })), {
      required: ['submit-weekdays', 'submit-start-time'],
      optional: [],
    })
  })

  it('an end time asked for, and a last date switched on, are needed', () => {
    expectParity(
      // The length and the end wait for a start to measure from.
      time(
        blank({
          ...blankTimes,
          startTime: '19:00',
          repeats: 'monthly',
          customEnd: true,
          endsOn: true,
        }),
      ),
      {
        required: ['submit-first-date', 'submit-end-time', 'submit-end-date'],
        optional: ['submit-length'],
        answered: ['submit-start-time'],
      },
    )
  })
})

describe('needed or optional, and the validation agrees — Details', () => {
  const details = (draft: ListingDraft, correction: boolean) => (
    <DetailsStep
      checks={checks}
      correction={correction}
      draft={draft}
      errors={stepErrors('details', draft)}
      languageOptions={[]}
      onChange={noop}
    />
  )

  it('the languages are needed, and so are a shown contact’s name and phone', () => {
    expectParity(details(blank({ languages: [], showContact: true }), true), {
      required: ['submit-languages', 'submit-contact-name', 'submit-contact-phone'],
      optional: ['submit-description', 'submit-title', 'submit-website', 'submit-contact-email'],
    })
  })
})

describe('needed or optional, and the validation agrees — a report', () => {
  const note = (intent: ReportIntent) => {
    const report = {
      ...EMPTY_REPORT,
      ...(intent === 'stopped' && { stopped: true }),
      ...(intent === 'nobody' && { nobodyOn: '', nobodyNote: '' }),
      ...(intent === 'other' && { other: '' }),
    }

    return (
      <NoteStep
        errors={reportErrors(report)}
        intent={intent}
        report={report}
        today="2026-12-01"
        onReport={noop}
      />
    )
  }

  it('stopped: its details may be left blank', () => {
    expectParity(note('stopped'), { required: [], optional: ['submit-report-details'] })
  })

  it('nobody there: neither the day nor the details is needed', () => {
    expectParity(note('nobody'), {
      required: [],
      optional: ['submit-nobody-on', 'submit-report-details'],
    })
  })

  it('something else: the words are the report, so they are needed', () => {
    expectParity(note('other'), { required: ['submit-report-details'], optional: [] })
  })
})

describe('needed or optional, and the validation agrees — Check', () => {
  it('the sender’s email is needed; the note to our admins is not', () => {
    const draft = blank()

    expectParity(
      <CheckStep
        challenge={{ ref: noop, waiting: false, blocked: null }}
        draft={draft}
        duplicates={[]}
        emailError={!isEmail(EMPTY_SENDER.email)}
        listing={listingOf(draft)}
        noteMax={userSubmissionValueMax('note')}
        sender={EMPTY_SENDER}
        onDistinct={noop}
        onEdit={noop}
        onMore={noop}
        onRemoveReport={noop}
        onSender={noop}
        onUndo={noop}
      />,
      { required: ['submit-sender-email'], optional: ['submit-note'] },
    )
  })
})
