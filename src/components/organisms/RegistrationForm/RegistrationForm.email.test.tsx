// @vitest-environment jsdom
//
// A DOM for the reason the submit spec has one: the property is a blur and a re-render — type a
// mistyped address, leave the box, read the box — which SSR markup cannot express.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RegistrationForm } from './RegistrationForm'

import { RegistrationRefusedError } from '@/config/api/mutate'
import { useRegistrationDraft } from '@/config/store'
import { mockEvent } from '@/mocks/events'

vi.mock('@payloadcms/sdk', () => ({
  PayloadSDK: class {
    request = vi.fn()
  },
}))
vi.mock('@/config/i18n', () => ({
  default: { resolvedLanguage: 'en', t: (key: string) => key },
}))

// Every key renders as itself, so an assertion names the exact copy shown.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { on: () => {}, off: () => {}, resolvedLanguage: 'en', store: { on: () => {} } },
  }),
}))

const EVENT_ID = 77
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

// A week and two weeks out, so the first option reads "Next week" on any day.
const event = {
  ...mockEvent,
  id: EVENT_ID,
  registrationQuestions: null,
  schedule: {
    ...mockEvent.schedule!,
    upcomingDates: [new Date(Date.now() + WEEK_MS), new Date(Date.now() + 2 * WEEK_MS)],
  },
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  useRegistrationDraft.getState().clearDraft()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function mount(initialRefusal?: RegistrationRefusedError, classEvent = event) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <RegistrationForm event={classEvent} initialRefusal={initialRefusal} />
      </QueryClientProvider>,
    )
  })
}

const email = () => container.querySelector<HTMLInputElement>('#email')!

async function typeAndLeave(value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

  await act(async () => {
    setValue?.call(email(), value)
    email().dispatchEvent(new Event('input', { bubbles: true }))
    // React's onBlur listens for focusout.
    email().dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })
}

describe('a mistyped email', () => {
  it('clears as soon as an edit makes it valid', async () => {
    await mount()
    await typeAndLeave('anna@gmail')

    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

    await act(async () => {
      setValue?.call(email(), 'anna@gmail.com')
      email().dispatchEvent(new Event('input', { bubbles: true }))
    })

    expect(container.querySelector('#email-error')).toBeNull()
  })

  it('is flagged on its own box as soon as the visitor leaves it', async () => {
    await mount()
    await typeAndLeave('anna@gmail')

    expect(container.querySelector('#email-error')?.textContent).toBe('common.form_errors.email')
    expect(email().getAttribute('aria-invalid')).toBe('true')
    expect(email().getAttribute('aria-describedby')).toBe('email-error')
    // The browser's own bubble never gets a say.
    expect(container.querySelector('form')?.noValidate).toBe(true)
  })

  // Only an edit clears SahajCloud's refusal: the schema would pass this address.
  it('keeps a refusal on its box when the visitor leaves it unedited', async () => {
    useRegistrationDraft.getState().setDraft(EVENT_ID, { email: 'anna@mailinator.com' })

    await mount(new RegistrationRefusedError('disposable_email', '', 'senderEmail'))
    await act(async () => {
      email().dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    })

    expect(container.querySelector('#email-error')?.textContent).toBe(
      'common.form_errors.disposable_email',
    )
  })

  it('waits for Register when the box is left empty', async () => {
    await mount()
    await typeAndLeave('')

    expect(container.querySelector('#email-error')).toBeNull()
    expect(email().getAttribute('aria-invalid')).toBeNull()
  })

  // The drawer remounts its content when it crosses between sheet and side panel.
  it('comes back flagged when a remount restores it', async () => {
    useRegistrationDraft.getState().setDraft(EVENT_ID, { email: 'anna@gmail' })

    await mount()

    expect(email().value).toBe('anna@gmail')
    expect(container.querySelector('#email-error')?.textContent).toBe('common.form_errors.email')
  })
})

describe('the first-class date', () => {
  it('drops a restored date that is no longer offered, and opens on the next', async () => {
    useRegistrationDraft.getState().setDraft(EVENT_ID, {
      startingAt: new Date(Date.now() - WEEK_MS).toISOString(),
    })

    await mount()

    expect(container.querySelector('#startingAt')?.textContent).toContain('Next week')
  })

  // A feed cached before a session still lists it once it has finished.
  it('offers no session that has already finished', async () => {
    const dates = [new Date(Date.now() - WEEK_MS), ...event.schedule.upcomingDates]

    await mount(undefined, { ...event, schedule: { ...event.schedule, upcomingDates: dates } })

    expect(container.querySelector('#startingAt')?.textContent).toContain('Next week')
  })

  it('opens on the next date, named by how far off it is', async () => {
    await mount()

    const trigger = container.querySelector('#startingAt')

    expect(trigger?.getAttribute('role')).toBe('combobox')
    expect(trigger?.textContent).toContain('Next week')
  })
})
