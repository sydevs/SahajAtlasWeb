// @vitest-environment jsdom
//
// This boots a DOM for the reason `ReportIssueForm.submit.test.tsx` does: what it covers is the
// screen AFTER an async submit resolves or is refused, and the request that submit produced.
// SSR markup can reach neither. The SDK is mocked at its boundary, so the real `sendEventSubmission`
// body mapping and refusal re-cast run inside the system under test.
import type { GeocodingFeature } from '@mapbox/search-js-core'
import type { ListingDraft, ListingStep } from '@/lib/event-submission'

import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider, notifyManager } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EventSubmissionForm } from './EventSubmissionForm'

import { emptyDraft, featureToPlace } from '@/lib/event-submission'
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
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', resolvedLanguage: 'en', on: () => {}, off: () => {} },
  }),
}))
// The geocoder is a custom element and the map a WebGL canvas; neither is under test here.
vi.mock('@mapbox/search-js-react', () => ({ Geocoder: () => null }))
vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({}) }))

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
  firstDate: '2030-11-05',
  startTime: '19:00',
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

/** The view's part, reduced to state: the panel edits a draft its owner holds. */
function Harness({
  initial,
  correction,
  startAt = 'review',
  reviewed,
}: {
  reviewed?: boolean
  initial: ListingDraft
  correction?: { eventId: number; baseDraft: ListingDraft }
  startAt?: ListingStep
}) {
  const [draft, setDraft] = useState(initial)
  const [step, setStep] = useState<ListingStep>(startAt)
  // The store's own rule: a session is reviewed once it has been at review, and a correction
  // opens there, so one reached through an Edit link arrives already reviewed.
  const [seenReview, setSeenReview] = useState(startAt === 'review' || Boolean(correction))
  const [sent, setSent] = useState(false)
  const [sender, setSender] = useState({ email: '', note: '' })

  return (
    <EventSubmissionForm
      context={context}
      correction={correction}
      draft={draft}
      reviewed={reviewed ?? seenReview}
      sender={sender}
      sent={sent}
      step={step}
      onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      onClose={() => {}}
      onSender={(patch) => setSender((current) => ({ ...current, ...patch }))}
      onSent={() => setSent(true)}
      onStep={(next) => {
        setStep(next)
        if (next === 'review') setSeenReview(true)
      }}
    />
  )
}

async function mount(props: Parameters<typeof Harness>[0]) {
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
  // The challenge page, not our hook. Its frame mounts with the review bar, so a step before
  // review has none to solve.
  if (container.querySelector('iframe')) {
    await act(async () => challengeFrameStub(container).solve())
  }

  return root
}

async function type(selector: string, value: string) {
  const field = container.querySelector<HTMLInputElement>(selector)

  if (!field) throw new Error(`no ${selector}`)

  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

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

const refuse = (code?: string) =>
  sdk.request.mockRejectedValue(
    Object.assign(new Error('Refused.'), {
      errors: [{ message: 'Refused.', ...(code ? { data: { code } } : {}) }],
      status: code ? 400 : 500,
    }),
  )

describe('EventSubmissionForm submit', () => {
  it('sends a new listing as a proposal, then shows the receipt', async () => {
    sdk.request.mockResolvedValue({ json: async () => ({ doc: { id: 7 } }) })

    const root = await mount({ initial: inPerson })

    await type('#submit-sender-email', 'ada@example.org')
    expect(container.textContent).not.toContain('submit.done.title')
    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)

    const { json } = sdk.request.mock.calls[0][0]

    expect(json.type).toBe('proposal')
    expect(json.senderEmail).toBe('ada@example.org')
    expect(json.proposed.address.mapboxId).toBe('dXJuOm1ieGFkcjoxMjM0')
    expect(json.location).toEqual({
      placeId: 'dXJuOm1ieHBsYzpBUVRC',
      regionId: 'dXJuOm1ieHBsYzpBVFk=',
      countryId: 'dXJuOm1ieHBsYzpJdTA',
    })
    expect(json).not.toHaveProperty('event')
    expect(json).not.toHaveProperty('regionHint')
    expect(json.proposed).not.toHaveProperty('region')
    // The receipt names the city the visitor chose.
    expect(container.textContent).toContain('submit.done.title')
    expect(container.textContent).toContain('submit.done.body')

    await act(async () => root.unmount())
  })

  it.each([
    ['captcha_failed', 'submit.errors.captcha'],
    ['captcha_unavailable', 'submit.errors.send_failed'],
    ['invalid_email', 'submit.errors.email'],
    ['disposable_email', 'submit.errors.disposable_email'],
    ['urls_not_allowed', 'submit.errors.urls_not_allowed'],
    ['content_unscannable', 'submit.errors.send_failed'],
    [undefined, 'submit.errors.send_failed'],
  ])('renders the %s refusal as its own sentence, never a bare failure', async (code, key) => {
    refuse(code)

    const root = await mount({ initial: inPerson })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(key)
    expect(container.textContent).not.toContain('submit.done.title')

    await act(async () => root.unmount())
  })

  it('will not send an online class without a city, and returns to Where', async () => {
    const root = await mount({
      initial: { ...inPerson, eventType: 'online', onlineUrl: 'https://meet.example/a' },
    })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).not.toHaveBeenCalled()
    expect(container.textContent).toContain('submit.where.title')
    expect(container.textContent).toContain('submit.errors.city_required')

    await act(async () => root.unmount())
  })

  it('needs the submitter’s own address', async () => {
    const root = await mount({ initial: inPerson })

    await type('#submit-sender-email', 'not-an-address')
    await submit()

    expect(sdk.request).not.toHaveBeenCalled()
    expect(container.textContent).toContain('submit.errors.email')

    await act(async () => root.unmount())
  })

  it('sends a correction naming its event, with only what changed', async () => {
    sdk.request.mockResolvedValue({ json: async () => ({ doc: { id: 8 } }) })

    const base = { ...inPerson, room: 'Hall A', contactPhone: '01865 000000' }
    const root = await mount({
      initial: { ...base, room: 'Hall B' },
      correction: { eventId: 507, baseDraft: base },
    })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    const { json } = sdk.request.mock.calls[0][0]

    expect(json.event).toBe(507)
    expect(json.proposed).toEqual({ address: { room: 'Hall B' } })
    expect(json).not.toHaveProperty('location')

    await act(async () => root.unmount())
  })

  it('sends a correction that only moves an online class to a new city', async () => {
    sdk.request.mockResolvedValue({ json: async () => ({ doc: { id: 9 } }) })

    const online: ListingDraft = {
      ...inPerson,
      eventType: 'online',
      address: null,
      city: { label: 'Oxford', city: 'Oxford', location: {} },
    }
    const root = await mount({
      initial: { ...online, city: featureToPlace(addressFeature) },
      correction: { eventId: 507, baseDraft: online },
    })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(container.textContent).not.toContain('submit.review.no_changes')
    expect(sdk.request.mock.calls[0][0].json.location.placeId).toBe('dXJuOm1ieHBsYzpBUVRC')

    await act(async () => root.unmount())
  })

  it('says so, and sends nothing, when a correction changes nothing', async () => {
    const root = await mount({
      initial: inPerson,
      correction: { eventId: 507, baseDraft: inPerson },
    })

    await type('#submit-sender-email', 'ada@example.org')
    await submit()

    expect(sdk.request).not.toHaveBeenCalled()
    expect(container.textContent).toContain('submit.review.no_changes')

    await act(async () => root.unmount())
  })
})

/** Presses the button whose visible text is `label` — the copy keys, under the identity `t`. */
async function press(label: string) {
  const button = [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label,
  )

  if (!button) throw new Error(`no ${label} button`)
  await act(async () => button.click())
}

describe('EventSubmissionForm steps', () => {
  it('lets Contact and About be skipped on the way to review', async () => {
    const root = await mount({ initial: inPerson, startAt: 'contact' })

    expect(container.textContent).toContain('submit.contact.title')
    await press('submit.chrome.skip')
    expect(container.textContent).toContain('submit.about.title')
    await press('submit.chrome.skip')
    expect(container.querySelector('#submit-sender-email')).not.toBeNull()

    await act(async () => root.unmount())
  })

  it('holds Where until an address is picked', async () => {
    const root = await mount({ initial: { ...inPerson, address: null }, startAt: 'where' })

    await press('submit.chrome.next')
    expect(container.textContent).toContain('submit.errors.address_required')
    expect(container.textContent).not.toContain('submit.when.title')

    await act(async () => root.unmount())
  })

  it('offers title, languages and website under Add more details, then returns to review', async () => {
    const root = await mount({ initial: inPerson })

    await press('submit.review.add_more')
    expect(container.querySelector('#submit-title')).not.toBeNull()
    expect(container.textContent).toContain('submit.more.languages_label')
    expect(container.querySelector('#submit-website')).not.toBeNull()
    await press('submit.chrome.back')
    expect(container.querySelector('#submit-sender-email')).not.toBeNull()

    await act(async () => root.unmount())
  })

  it('holds Add more details while the website is not a web address', async () => {
    const root = await mount({
      initial: { ...inPerson, website: 'oxford.example' },
      startAt: 'more',
    })

    await press('submit.chrome.back')
    expect(container.textContent).toContain('submit.errors.online_url')
    expect(container.querySelector('#submit-website')).not.toBeNull()

    await act(async () => root.unmount())
  })

  it('keeps the submitter’s address and note across a details round trip', async () => {
    const root = await mount({ initial: inPerson })

    await type('#submit-sender-email', 'ada@example.org')
    await press('submit.review.add_more')
    await press('submit.chrome.back')
    expect(container.querySelector<HTMLInputElement>('#submit-sender-email')?.value).toBe(
      'ada@example.org',
    )

    await act(async () => root.unmount())
  })

  it('returns an Edit link’s step straight to review once review has been seen', async () => {
    // A correction opens on review, so a step it reaches came from a listing Edit link.
    const root = await mount({
      initial: inPerson,
      correction: { eventId: 507, baseDraft: inPerson },
      startAt: 'when',
    })

    await press('submit.chrome.next')
    expect(container.querySelector('#submit-sender-email')).not.toBeNull()

    await act(async () => root.unmount())
  })

  it('returns to review when its owner says review was reached before a remount', async () => {
    const root = await mount({ initial: inPerson, startAt: 'when', reviewed: true })

    await press('submit.chrome.next')
    expect(container.querySelector('#submit-sender-email')).not.toBeNull()

    await act(async () => root.unmount())
  })

  it('walks a new listing on through each step the first time', async () => {
    const root = await mount({ initial: inPerson, startAt: 'when' })

    await press('submit.chrome.next')
    expect(container.textContent).toContain('submit.contact.title')

    await act(async () => root.unmount())
  })

  // A host whose CSP refuses the challenge frame left Submit dead with nothing saying why.
  it('says when the security check is blocked, and offers to load it again', async () => {
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={new QueryClient()}>
            <Harness initial={inPerson} />
          </QueryClientProvider>
        </MemoryRouter>,
      )
    })

    const frame = container.querySelector('iframe')

    if (!frame) throw new Error('no challenge frame')
    await act(async () => sendFromFrame(frame, { type: 'error' }))

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'common.form_errors.captcha_blocked',
    )
    expect(
      [...container.querySelectorAll('button')].some(
        (button) => button.textContent === 'common.errors.retry',
      ),
    ).toBe(true)

    act(() => root.unmount())
  })
})
