// @vitest-environment jsdom
//
// This is the second spec in the unit lane to boot a DOM. It opts in
// per-file, so the rest stays node-only (see `docs/testing.md`). It earns
// that the same way `reset-boundary` does. What it covers is a re-render
// that SSR markup cannot express — the screen you land on AFTER an async
// submit resolves or rejects.
//
// This is the one assertion issue #103 is actually about. The old form
// called `window.alert(JSON.stringify(payload))` and then
// `setSubmitted(true)`, so every report showed the thank-you screen, and
// none of them reached a server. Its sibling spec can only drive the story
// prop (`initialSubmitted`), which short-circuits the derivation. So with that
// spec alone, restoring the bug keeps the lane green. Here the ONLY way to the
// thank-you screen is a resolved POST.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
  onlineManager,
} from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReportIssueForm } from './ReportIssueForm'

import { queryClient } from '@/config/query-client'
import { challengeFrameStub, sendFromFrame } from '@/test-support/turnstile-frame'
import { type ReportContext } from '@/lib/report'
import { mockReportForm } from '@/mocks/report-form'

// This mocks at the SDK boundary, not at our own `api` module. That keeps
// the real `sendReport` — its body mapping, its zod parse, its
// refusal re-cast — inside the system under test. So this spec covers the
// JOIN between the endpoint and the screen.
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
    t: (key: string) =>
      ({
        'common.report.sent': 'THANKYOU',
        'common.form_errors.send_failed': 'SEND_FAILED',
        'common.form_errors.captcha': 'CAPTCHA_FAILED',
        'common.report.submit': 'Send report',
        'common.form_errors.captcha_blocked': 'CAPTCHA_BLOCKED',
      })[key] ?? key,
    i18n: { on: () => {}, off: () => {}, resolvedLanguage: 'en' },
  }),
}))

const context: ReportContext = {
  path: '/india/pune/e/42',
  pageUrl: 'https://host.example/classes',
  locale: 'en',
  userAgent: 'TestAgent/1.0',
}

// ⚠ React Query publishes a settled mutation from a 0ms timer, which async `act` sometimes runs
// and sometimes does not (`docs/testing.md`, the Radix focus-restore race), so a read of the
// failure screen passed at random. A microtask lands inside the submit's `act` every time.
notifyManager.setScheduler(queueMicrotask)

let container: HTMLDivElement
// This stands in for the challenge PAGE, rather than for OUR hook. The real `useTurnstile`
// frames that page and takes its token over `postMessage`, which is what gives the form a
// token and enables Send. Mocking the hook instead would skip the very wiring under test.
let challenge: ReturnType<typeof challengeFrameStub>

beforeEach(() => {
  sdk.request.mockReset()

  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  container.remove()
})

/** Mount the form and let the captcha's callback settle, so Send is enabled. */
async function mountForm(
  client = new QueryClient({ defaultOptions: { mutations: { retry: 0 } } }),
) {
  const root = createRoot(container)

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ReportIssueForm context={context} form={mockReportForm} onClose={() => {}} />
      </QueryClientProvider>,
    )
  })

  // The frame is appended in an effect, so the stub attaches once the form has mounted.
  challenge = challengeFrameStub(container)
  await act(async () => challenge.solve())

  return root
}

/**
 * Type into a control the way React sees it. Assigning `.value` directly
 * is invisible to React's value tracker, so the change never reaches
 * react-hook-form, and the form stays invalid. The native setter is what
 * makes the input event count.
 */
async function type(selector: string, value: string) {
  const field = container.querySelector<HTMLTextAreaElement>(selector)

  if (!field) throw new Error(`no ${selector}`)

  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  const setValue = Object.getOwnPropertyDescriptor(prototype.prototype, 'value')?.set

  await act(async () => {
    setValue?.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function submit() {
  const form = container.querySelector('form')

  await act(async () => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

const MESSAGE = 'The venue address on this class is wrong.'

describe('ReportIssueForm submit', () => {
  it('shows the thank-you screen only after the POST actually resolves', async () => {
    sdk.request.mockResolvedValue({ json: async () => ({ doc: { id: 42 } }) })

    const root = await mountForm()

    await type('#report-field-0', MESSAGE)
    // Before the submit there is no thank-you — and the request has not been made.
    expect(container.textContent).not.toContain('THANKYOU')
    expect(sdk.request).not.toHaveBeenCalled()

    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(sdk.request.mock.calls[0][0].path).toBe('/user-submissions')
    expect(sdk.request.mock.calls[0][0].json.submissionData).toContainEqual({
      field: 'message',
      value: MESSAGE,
    })
    // The row names the authored form it was rendered from. Without it the collection refuses
    // the whole submission (`form: This field is required.`), and that refusal carries no code,
    // so the sender would see the generic failure with everything they typed lost.
    expect(sdk.request.mock.calls[0][0].json.form).toBe(mockReportForm.id)
    expect(container.textContent).toContain('THANKYOU')

    await act(async () => root.unmount())
  })

  it('does NOT show the thank-you screen when the send fails', async () => {
    // A 502: the endpoint verified the captcha but the mail provider refused, so the
    // report reached nobody. This is the case the old `window.alert` path called success.
    sdk.request.mockRejectedValue(
      Object.assign(new Error('Could not deliver your message.'), {
        errors: [{ message: 'Could not deliver your message.' }],
        status: 502,
      }),
    )

    const root = await mountForm()

    await type('#report-field-0', MESSAGE)
    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(container.textContent).not.toContain('THANKYOU')
    expect(container.textContent).toContain('SEND_FAILED')
    // An assertive alert, tied to THIS sentence: a bare `role="alert"` is also satisfied by
    // FormField's own error span.
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('SEND_FAILED')
    // The typed message survives, so the retry costs nothing to compose.
    expect(container.querySelector<HTMLTextAreaElement>('#report-field-0')?.value).toBe(MESSAGE)

    await act(async () => root.unmount())
  })

  // A blocked captcha used to publish `contact@sydevelopers.com` as a `mailto:` link on any host
  // page whose CSP blocked the challenge (#182). The form's job is to explain the dead button,
  // not to offer another way to send.
  it('says why Send is dead when the challenge frame reports an error, and offers no inbox', async () => {
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <ReportIssueForm context={context} form={mockReportForm} onClose={() => {}} />
        </QueryClientProvider>,
      )
    })

    const frame = container.querySelector('iframe')

    if (!frame) throw new Error('no Turnstile challenge frame')

    await act(async () => sendFromFrame(frame, { type: 'error' }))

    expect(container.textContent).toContain('CAPTCHA_BLOCKED')
    expect(container.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(true)
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull()

    // Try again mounts a fresh frame, inside the notice it answers, as every form's does.
    const alert = container.querySelector('[role="alert"]')
    const retry = [...(alert?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent === 'common.errors.retry',
    )

    expect(retry).toBeDefined()
    await act(async () => retry?.click())
    expect(container.textContent).not.toContain('CAPTCHA_BLOCKED')
    expect(container.querySelector('iframe')).not.toBe(frame)

    await act(async () => root.unmount())
  })

  it('resets the captcha after a failure, because the token may already be spent', async () => {
    // The endpoint redeems a single-use token during verification, BEFORE it
    // mails. So on a 502, the token in hand is spent, and re-sending it
    // would be refused as a replay. The retry the failure copy offers only
    // works if the challenge is re-run.
    sdk.request.mockRejectedValue(
      Object.assign(new Error('Could not deliver your message.'), { status: 502 }),
    )

    const root = await mountForm()

    await type('#report-field-0', MESSAGE)
    expect(challenge.resetCount()).toBe(0)

    await submit()

    expect(challenge.resetCount()).toBe(1)

    await act(async () => root.unmount())
  })

  it('renders the captcha refusal copy for a 403, not the generic sentence', async () => {
    sdk.request.mockRejectedValue(
      Object.assign(new Error('Captcha verification failed.'), {
        errors: [{ message: 'Captcha verification failed.', code: 'captcha_failed' }],
        status: 403,
      }),
    )

    const root = await mountForm()

    await type('#report-field-0', MESSAGE)
    await submit()

    // The one branch the SSR spec cannot reach: it needs a REJECTED mutation carrying the
    // endpoint's machine-readable code.
    expect(container.textContent).toContain('CAPTCHA_FAILED')
    expect(container.textContent).not.toContain('SEND_FAILED')
    expect(container.textContent).not.toContain('THANKYOU')

    await act(async () => root.unmount())
  })

  // The same keys `RegistrationForm.submit.test.tsx` expects for these codes: both forms read
  // `INPUT_REFUSAL_KEYS`, so a visitor turned away by either one reads the same sentence (#259).
  it.each([
    ['invalid_email', 'common.form_errors.email'],
    ['disposable_email', 'common.form_errors.disposable_email'],
    ['urls_not_allowed', 'common.form_errors.urls_not_allowed'],
  ])('words %s exactly as the registration form does', async (code, key) => {
    sdk.request.mockRejectedValue(
      Object.assign(new Error('Refused.'), {
        errors: [{ message: 'Refused.', data: { code } }],
        status: 400,
      }),
    )

    const root = await mountForm()

    await type('#report-field-0', MESSAGE)
    await submit()

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(key)

    await act(async () => root.unmount())
  })
})

// This form is reached because something already failed, often the network. The cases above
// reject the request while React Query still believes it is online; here it has seen the browser
// go offline, and the form mounts under the app's own client, whose mutation default is what
// answers for an offline send.
describe('ReportIssueForm, sent while the browser is offline', () => {
  afterEach(() => {
    onlineManager.setOnline(true)
    queryClient.clear()
  })

  it('makes the attempt and shows the failure, instead of pausing until the connection returns', async () => {
    sdk.request.mockRejectedValue(new TypeError('Failed to fetch'))

    const root = await mountForm(queryClient)

    await type('#report-field-0', MESSAGE)
    onlineManager.setOnline(false)
    await submit()

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('SEND_FAILED')
    expect(challenge.resetCount()).toBe(1)

    // Nothing is left queued to send by itself once the connection is back.
    await act(async () => onlineManager.setOnline(true))

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(container.textContent).not.toContain('THANKYOU')

    await act(async () => root.unmount())
  })
})

describe('ReportIssueForm, submitted twice at once', () => {
  it('sends a token once when two submits clear validation together', async () => {
    sdk.request.mockRejectedValue(
      Object.assign(new Error('Could not deliver your message.'), { status: 502 }),
    )

    const root = await mountForm()

    await type('#report-field-0', MESSAGE)

    const form = container.querySelector('form')

    // Two Enter presses inside one validation pass: both callbacks run before React re-renders.
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(sdk.request).toHaveBeenCalledTimes(1)

    await act(async () => root.unmount())
  })
})
