// @vitest-environment jsdom
//
// This boots a DOM for the reason `ReportIssueForm.submit.test.tsx` does: what it covers is the
// screen AFTER an async submit resolves or is refused, and the request that submit produced.
// SSR markup can reach neither. The SDK is mocked at its boundary, so the real `sendEventSubmission`
// body mapping and refusal re-cast run inside the system under test.
import type { PossibleDuplicate } from './CheckStep'
import type { GeocodingFeature } from '@mapbox/search-js-core'
import type { FixIntent, ListingDraft, ListingReport, ListingStep } from '@/lib/event-submission'

import { Activity, act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider, notifyManager } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EventSubmissionForm } from './EventSubmissionForm'

import { DrawerSlotsProvider } from '@/components/atoms/Drawer'
import { EMPTY_REPORT, emptyDraft, featureToPlace, previewEvent } from '@/lib/event-submission'
import { mockEvent } from '@/mocks/events'
import { userSubmissionValueMax } from '@/config/api/mutate'
import { challengeFrameStub, sendFromFrame } from '@/test-support/turnstile-frame'

const sdk = vi.hoisted(() => ({ find: vi.fn(), findByID: vi.fn(), request: vi.fn() }))

vi.mock('@payloadcms/sdk', () => ({
  PayloadSDK: class {
    find = sdk.find
    findByID = sdk.findByID
    request = sdk.request
  },
}))
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))
// The checks resolve at once, by pattern alone: their chunk and libraries are `listing-checks`'s
// own specs' subject, and a load that outlived `act` would leave Continue and Send unanswered.
vi.mock('@/lib/listing-checks', async (original) => {
  const { createListingChecks } = await import('@/lib/listing-checks/checks')
  const checks = createListingChecks({ locale: 'en', freeWords: [] })

  return {
    ...(await original<typeof import('@/lib/listing-checks')>()),
    loadListingChecks: () => Promise.resolve(checks),
  }
})
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', resolvedLanguage: 'en', on: () => {}, off: () => {} },
  }),
}))
// The geocoder is a custom element and the map a WebGL canvas; neither is under test here.
vi.mock('@mapbox/search-js-react', () => ({ Geocoder: () => null }))
vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({}) }))
// No pin here, as in CI: a developer's own `.env.local` token would draw one this mock has no map for.
vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', '')

// React Query notifies on a 0ms timer, which an `act` may or may not run before it returns, so a
// refusal's alert sometimes rendered after the assertion read the page. A microtask always does.
notifyManager.setScheduler(queueMicrotask)

const addressFeature = {
  type: 'Feature',
  id: 'address.1',
  geometry: { type: 'Point', coordinates: [-0.1276, 51.5034] },
  properties: {
    mapbox_id: 'dXJuOm1ieGFkcjoxMjM0',
    feature_type: 'address',
    name: '10 Downing Street',
    full_address: '10 Downing Street, London',
    coordinates: { longitude: -0.1276, latitude: 51.5034 },
    context: {
      place: { mapbox_id: 'dXJuOm1ieHBsYzpBUVRC', name: 'London' },
      region: { mapbox_id: 'dXJuOm1ieHBsYzpBVFk=', name: 'England' },
      country: { mapbox_id: 'dXJuOm1ieHBsYzpJdTA', name: 'United Kingdom', country_code: 'gb' },
    },
  },
} as unknown as GeocodingFeature

const inPerson: ListingDraft = {
  ...emptyDraft('Europe/London', ['en']),
  address: featureToPlace(addressFeature),
  venueName: 'Balham Library',
  firstDate: '2030-11-05',
  startTime: '19:00',
  endTime: '20:30',
  weekdays: ['TU'],
}

const context = {
  path: '/add',
  pageUrl: 'https://host.example/classes',
  locale: 'en',
  userAgent: 'TestAgent/1.0',
}

let container: HTMLDivElement

beforeEach(() => {
  sdk.request.mockReset()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  container.remove()
  vi.unstubAllGlobals()
})

type HarnessProps = {
  initial: ListingDraft
  /** A correction to the published mock class, opened as `initial`. */
  correcting?: boolean
  startAt?: ListingStep
  reviewed?: boolean
  /** Listed classes the view found at about this place, meeting at about this time. */
  duplicates?: PossibleDuplicate[]
}

/** The view's part, reduced to state: the form edits a draft its owner holds. */
function Harness({
  initial,
  correcting = false,
  startAt = 'review',
  reviewed,
  duplicates,
}: HarnessProps) {
  const [draft, setDraft] = useState(initial)
  const [distinct, setDistinct] = useState<number[]>([])
  const [step, setStep] = useState<ListingStep>(startAt)
  // The store's own rule: a session is reviewed once it has been at review.
  const [seenReview, setSeenReview] = useState(startAt === 'review')
  const [sent, setSent] = useState(false)
  const [sender, setSender] = useState({ email: '', note: '' })
  const [report, setReport] = useState<ListingReport>(EMPTY_REPORT)
  const [intent, setIntent] = useState<FixIntent | null>(null)
  const event = { ...mockEvent, id: 507 }
  const listing = previewEvent(draft, {
    path: '/x',
    title: draft.title,
    base: correcting ? { event, draft: initial } : undefined,
  })
  const go = (next: ListingStep) => {
    setStep(next)
    if (next === 'review') setSeenReview(true)
  }

  return (
    <EventSubmissionForm
      context={context}
      correction={correcting ? { event, baseDraft: initial } : undefined}
      distinct={distinct}
      draft={draft}
      duplicates={duplicates}
      intent={intent}
      listing={listing}
      report={report}
      reviewed={reviewed ?? seenReview}
      sender={sender}
      sent={sent}
      step={step}
      onAnswer={(next, at) => {
        setIntent(next)
        go(at)
      }}
      onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      onClose={() => {}}
      onDistinct={(ids) => setDistinct((current) => [...new Set([...current, ...ids])])}
      onReport={(patch) => setReport((current) => ({ ...current, ...patch }))}
      onSender={(patch) => setSender((current) => ({ ...current, ...patch }))}
      onSent={() => setSent(true)}
      onStep={go}
    />
  )
}

async function mount(props: HarnessProps, { solve = true } = {}) {
  const root = createRoot(container)

  await act(async () => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Harness {...props} />
        </QueryClientProvider>
      </MemoryRouter>,
    )
  })
  // The challenge page, not our hook. Its frame mounts with Check, so a step before it has none.
  if (solve && container.querySelector('iframe')) {
    await act(async () => challengeFrameStub(container).solve())
  }

  return root
}

async function type(selector: string, value: string) {
  const field = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)

  if (!field) throw new Error(`no ${selector}`)

  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  const setValue = Object.getOwnPropertyDescriptor(prototype.prototype, 'value')?.set

  await act(async () => {
    setValue?.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function submit() {
  await act(async () => {
    container
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

async function press(text: string) {
  const button = [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === text,
  )

  if (!button) throw new Error(`no button "${text}"`)
  await act(async () => button.click())
}

const refuse = (code?: string) =>
  sdk.request.mockRejectedValue(
    Object.assign(new Error('Refused.'), {
      errors: [{ message: 'Refused.', ...(code ? { data: { code } } : {}) }],
      status: code ? 400 : 500,
    }),
  )

const accept = () => sdk.request.mockResolvedValue({ json: async () => ({ doc: { id: 7 } }) })

describe('a class that may already be listed', () => {
  const listed: PossibleDuplicate[] = [
    {
      id: 404,
      title: 'Wednesday evening meditation',
      path: '/gb/london/404',
      event: mockEvent,
    },
  ]
  const noticed = () =>
    [...container.querySelectorAll('a')].find((link) => link.getAttribute('href') === '/gb/london/404') // prettier-ignore

  it('names the listed class on Check, with a link to its page', async () => {
    const root = await mount({ initial: inPerson, duplicates: listed })

    expect(container.textContent).toContain('submit.duplicate.title')
    expect(noticed()?.textContent).toContain('Wednesday evening meditation')

    await act(async () => root.unmount())
  })

  it('names an untitled online class as online, as its own page does', async () => {
    const untitled = {
      ...listed[0],
      title: '',
      event: { ...mockEvent, eventType: 'online' as const },
    }
    const root = await mount({ initial: inPerson, duplicates: [untitled] })

    expect(noticed()?.textContent).toContain('common.format.online')

    await act(async () => root.unmount())
  })

  it('takes the notice away once the sender says it is a different class', async () => {
    const root = await mount({ initial: inPerson, duplicates: listed })

    await press('submit.duplicate.distinct')

    expect(container.textContent).not.toContain('submit.duplicate.title')
    expect(noticed()).toBeUndefined()

    await act(async () => root.unmount())
  })

  it('tells our admins which classes the sender ruled out', async () => {
    accept()

    const root = await mount({ initial: inPerson, duplicates: listed })

    await press('submit.duplicate.distinct')
    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    const { json } = sdk.request.mock.calls[0][0]
    const note = json.submissionData.find((pair: { field: string }) => pair.field === 'note')

    expect(note.value).toContain('submit.duplicate.note')

    await act(async () => root.unmount())
  })

  it('leaves the sender less room to write, and takes no more away as they answer', async () => {
    const root = await mount({ initial: inPerson, duplicates: listed })
    const field = () => Number(container.querySelector('#submit-note')?.getAttribute('maxlength'))
    const whole = userSubmissionValueMax('note')
    // Room for every class on screen is held before the first answer. A bound that shrank as
    // `ruledOut` grew would let a sender fill the field, answer, and lose the submission to the
    // code-less 400 this reservation exists to prevent — `maxLength` truncates nothing already typed.
    const offered = field()

    expect(offered).toBeLessThan(whole)
    await press('submit.duplicate.distinct')
    expect(field()).toBe(offered)

    await act(async () => root.unmount())
  })

  it('is a suggestion, not a stop: Send goes through with the notice unanswered', async () => {
    accept()

    const root = await mount({ initial: inPerson, duplicates: listed })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    const { json } = sdk.request.mock.calls[0][0]

    expect(json.type).toBe('proposal')
    expect(json.submissionData.find((pair: { field: string }) => pair.field === 'note')).toBeUndefined() // prettier-ignore

    await act(async () => root.unmount())
  })

  it('never shows the notice on a correction, which already names its class', async () => {
    const root = await mount({ initial: inPerson, correcting: true, duplicates: listed })

    expect(container.textContent).not.toContain('submit.duplicate.title')

    await act(async () => root.unmount())
  })
})

describe('a new listing', () => {
  it('sends the listing as a proposal, then says our admins check it', async () => {
    accept()

    const root = await mount({ initial: inPerson })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)

    const { json } = sdk.request.mock.calls[0][0]

    expect(json.type).toBe('proposal')
    expect(json.senderEmail).toBe('ada@example.org')
    expect(json.proposed.address).toMatchObject({
      mapboxId: 'dXJuOm1ieGFkcjoxMjM0',
      venueName: 'Balham Library',
    })
    expect(json.proposed).not.toHaveProperty('contactEmail')
    expect(json.location).toEqual({
      placeId: 'dXJuOm1ieHBsYzpBUVRC',
      regionId: 'dXJuOm1ieHBsYzpBVFk=',
      countryId: 'dXJuOm1ieHBsYzpJdTA',
    })
    expect(json).not.toHaveProperty('event')
    expect(container.textContent).toContain('submit.done.heading')
    expect(container.textContent).toContain('submit.done.body_check')

    await act(async () => root.unmount())
  })

  it.each([
    ['captcha_failed', 'common.form_errors.captcha'],
    ['captcha_unavailable', 'common.form_errors.send_failed'],
    ['invalid_email', 'common.form_errors.email'],
    ['disposable_email', 'common.form_errors.disposable_email'],
    ['urls_not_allowed', 'common.form_errors.urls_not_allowed'],
    ['content_unscannable', 'common.form_errors.send_failed'],
    [undefined, 'common.form_errors.send_failed'],
  ])('renders the %s refusal as its own sentence, never a bare failure', async (code, key) => {
    refuse(code)

    const root = await mount({ initial: inPerson })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(key)
    expect(container.textContent).not.toContain('submit.done.heading')

    await act(async () => root.unmount())
  })

  it('needs the sender’s own address', async () => {
    const root = await mount({ initial: inPerson })

    await submit()

    expect(sdk.request).not.toHaveBeenCalled()
    expect(container.textContent).toContain('common.form_errors.email')

    await act(async () => root.unmount())
  })

  it('will not send an online class without a city, and returns to Place', async () => {
    const root = await mount({
      initial: { ...inPerson, eventType: 'online', onlineUrl: 'https://meet.example/a' },
    })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).not.toHaveBeenCalled()
    expect(container.textContent).toContain('submit.where.type_label')
    expect(container.textContent).toContain('submit.errors.city_required')

    await act(async () => root.unmount())
  })

  it('opens each step at its top, wherever the last one was scrolled to', async () => {
    const root = await mount({ initial: inPerson, startAt: 'where' })
    const body = () => container.querySelector<HTMLElement>('[data-band="body"]')!

    body().scrollTop = 300
    await submit()
    expect(container.textContent).toContain('submit.when.how_often')
    expect(body().scrollTop).toBe(0)

    await act(async () => root.unmount())
  })

  it('walks through Place, Time and Details to Check the first time', async () => {
    const root = await mount({ initial: inPerson, startAt: 'where' })

    for (const heading of [
      'submit.when.how_often',
      'submit.details.intro',
      'submit.review.title',
    ]) {
      await submit()
      expect(container.textContent).toContain(heading)
    }

    await act(async () => root.unmount())
  })

  it('takes the length back when it is pressed again, leaving a start alone', async () => {
    const root = await mount({ initial: inPerson, startAt: 'when' })
    const chosen = () =>
      [...container.querySelectorAll('#submit-length-label ~ * [aria-checked="true"]')].map(
        (item) => item.textContent,
      )

    expect(chosen()).toEqual(['submit.when.duration_90'])
    await press('submit.when.duration_90')
    expect(chosen()).toEqual([])
    // Nothing on Time is refused for it: the length is optional.
    await submit()
    expect(container.textContent).toContain('submit.details.intro')

    await act(async () => root.unmount())
  })

  it('holds Place while the room holds the time, and says where the time goes', async () => {
    const root = await mount({
      initial: { ...inPerson, room: 'Upstairs 7.30pm' },
      startAt: 'where',
    })

    await submit()
    expect(container.textContent).toContain('submit.where.type_label')
    expect(container.textContent).toContain('submit.misplaced.time')

    await type('#submit-room', 'Upstairs')
    await submit()
    expect(container.textContent).toContain('submit.when.how_often')

    await act(async () => root.unmount())
  })

  it('reads every line back with Edit, and the empty optional parts in one row with Add', async () => {
    const root = await mount({ initial: inPerson })
    const buttons = [...container.querySelectorAll('button')].map(
      (button) => button.getAttribute('aria-label') ?? '',
    )

    // A new class is named by SahajCloud, so Check has no name line to edit.
    expect(buttons).not.toContain('submit.review.edit: submit.details.name_label')
    expect(buttons).toContain('submit.review.edit: submit.summary.where')
    expect(buttons).toContain('submit.review.add: submit.review.not_added')
    expect(buttons.filter((label) => label.startsWith('submit.review.add'))).toHaveLength(1)
    expect(container.textContent).toContain(
      'submit.summary.contact, submit.about.description_label, submit.details.website_label',
    )

    await act(async () => root.unmount())
  })

  it('returns an Edit or Add straight to Check once Check has been seen', async () => {
    const root = await mount({ initial: inPerson })
    const add = container.querySelector<HTMLButtonElement>(
      '[aria-label="submit.review.add: submit.review.not_added"]',
    )

    await act(async () => add?.click())
    expect(container.textContent).toContain('submit.details.intro')

    await submit()
    expect(container.textContent).toContain('submit.review.title')

    await act(async () => root.unmount())
  })

  // A host whose CSP refuses the challenge frame left Send dead with nothing saying why.
  it('says when the security check is blocked, and offers to load it again', async () => {
    const root = await mount({ initial: inPerson }, { solve: false })
    const frame = container.querySelector('iframe')

    if (!frame) throw new Error('no challenge frame')
    await act(async () => sendFromFrame(frame, { type: 'error' }))

    const alert = container.querySelector('[role="alert"]')

    expect(alert?.textContent).toContain('common.form_errors.captcha_blocked')
    // Try again sits inside the notice it answers.
    expect(
      [...(alert?.querySelectorAll('button') ?? [])].some(
        (button) => button.textContent === 'errors.page.retry',
      ),
    ).toBe(true)

    await act(async () => root.unmount())
  })
})

describe('a correction', () => {
  const published = (): ListingDraft => ({
    ...inPerson,
    showContact: true,
    contactName: 'Ada',
    contactPhone: '020 7946 0000',
  })

  it('opens on "What needs fixing?", and an answer opens only its own step', async () => {
    const root = await mount({ initial: published(), correcting: true, startAt: 'fix' })

    expect(container.textContent).toContain('correction.fix.intro')
    await press('correction.fix.details')
    expect(container.textContent).toContain('submit.details.intro')
    expect(container.textContent).toContain('submit.details.title_keep')
    await submit()
    expect(container.textContent).toContain('correction.changes.title')

    await act(async () => root.unmount())
  })

  it('sends its event with only what changed, shown as Was and Now', async () => {
    accept()

    const root = await mount({ initial: published(), correcting: true, startAt: 'details' })

    await type('#submit-contact-phone', '020 7946 1111')
    await submit()
    expect(container.textContent).toContain('correction.changes.was')
    expect(container.textContent).toContain('020 7946 1111')

    await act(async () => challengeFrameStub(container).solve())
    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    const { json } = sdk.request.mock.calls[0][0]

    expect(json.event).toBe(507)
    expect(json.proposed).toEqual({ contactPhone: '020 7946 1111' })
    expect(container.textContent).toContain('correction.done.body_correct')

    await act(async () => root.unmount())
  })

  it('takes a change back with Undo', async () => {
    const root = await mount({ initial: published(), correcting: true, startAt: 'details' })

    await type('#submit-contact-phone', '020 7946 1111')
    await submit()
    await press('correction.changes.undo')
    expect(container.textContent).toContain('correction.changes.none')

    await act(async () => root.unmount())
  })

  it('sends nothing, and says so, when nothing changed and nothing is reported', async () => {
    const root = await mount({ initial: published(), correcting: true })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).not.toHaveBeenCalled()
    expect(container.textContent).toContain('correction.changes.none')

    await act(async () => root.unmount())
  })

  it('sends "nobody was there" as a note alone, and says the listing stays as it is', async () => {
    accept()

    const root = await mount({ initial: published(), correcting: true, startAt: 'fix' })

    await press('correction.fix.nobody')
    expect(container.textContent).toContain('correction.note.nobody_title')
    await type('#submit-report-details', 'The door was locked.')
    await submit()
    await act(async () => challengeFrameStub(container).solve())
    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    const { json } = sdk.request.mock.calls[0][0]
    const note = json.submissionData.find((pair: { field: string }) => pair.field === 'note')

    expect(json.event).toBe(507)
    expect(json.proposed).toEqual({})
    expect(note.value).toContain('correction.note.nobody_default')
    expect(note.value).toContain('The door was locked.')
    expect(container.textContent).toContain('correction.done.heading_report')

    await act(async () => root.unmount())
  })

  it('holds "Something else" until it has words', async () => {
    const root = await mount({ initial: published(), correcting: true, startAt: 'fix' })

    await press('correction.fix.other')
    await submit()
    expect(container.textContent).toContain('correction.note.other_required')

    await type('#submit-report-details', 'The phone number is wrong.')
    await submit()
    expect(container.textContent).toContain('correction.changes.title')

    await act(async () => root.unmount())
  })
})

// Inline, the page scrolls rather than the panel, so each new screen — a step, Check, the
// receipt — brings its own top back into view, and nothing else does: not the screen the flow
// opened on, and not the column shown again after the expanded map closes.
describe('inline, a new screen', () => {
  let scrolled: ReturnType<typeof vi.fn>
  const original = {
    scrollIntoView: (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView,
    rect: Element.prototype.getBoundingClientRect,
  }

  beforeEach(() => {
    scrolled = vi.fn()
    ;(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView = scrolled
    // The page has scrolled every screen's top above the window.
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const top = this.getAttribute('data-band') === 'body' ? -200 : 0

      return { top, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 } as DOMRect
    }
  })

  afterEach(() => {
    ;(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView = original.scrollIntoView
    Element.prototype.getBoundingClientRect = original.rect
  })

  const inline = (visible = true) => (
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <DrawerSlotsProvider mode="inline">
          <Activity mode={visible ? 'visible' : 'hidden'}>
            <Harness initial={inPerson} startAt="where" />
          </Activity>
        </DrawerSlotsProvider>
      </QueryClientProvider>
    </MemoryRouter>
  )

  it('comes into view, Check included, but not the screen the flow opened on', async () => {
    const root = createRoot(container)

    await act(async () => root.render(inline()))
    expect(scrolled).not.toHaveBeenCalled()

    await submit()
    expect(container.textContent).toContain('submit.when.how_often')
    expect(scrolled).toHaveBeenCalledTimes(1)

    await submit()
    expect(container.textContent).toContain('submit.details.intro')
    expect(scrolled).toHaveBeenCalledTimes(2)

    await submit()
    expect(container.textContent).toContain('submit.review.title')
    expect(scrolled).toHaveBeenCalledTimes(3)

    await act(async () => root.unmount())
  })

  it('leaves the page alone when the column is shown again after the expanded map', async () => {
    const root = createRoot(container)

    await act(async () => root.render(inline()))
    await submit()
    const before = scrolled.mock.calls.length

    await act(async () => root.render(inline(false)))
    await act(async () => root.render(inline(true)))
    expect(scrolled).toHaveBeenCalledTimes(before)

    await act(async () => root.unmount())
  })
})
