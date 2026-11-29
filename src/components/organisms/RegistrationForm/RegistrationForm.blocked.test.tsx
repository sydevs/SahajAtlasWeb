// @vitest-environment jsdom
//
// A failed security check pauses sign-up, and only sign-up: the form says why, keeps Register off,
// and offers Try again, which mounts a fresh challenge that can still succeed. The states follow
// the challenge page's messages, which only a DOM can deliver — the same reason
// `RegistrationForm.submit.test.tsx` boots one.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RegistrationForm } from './RegistrationForm'

import { challengeFrameStub, sendFromFrame } from '@/test-support/turnstile-frame'

vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))

// Every key renders as itself, so an assertion names the exact copy shown.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { on: () => {}, off: () => {}, resolvedLanguage: 'en' },
  }),
}))

let container: HTMLDivElement

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  container.remove()
})

async function mountForm() {
  const root = createRoot(container)

  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <RegistrationForm
          eventId={42}
          eventTitle="Evening meditation"
          isOnline={false}
          questions={['questions']}
          upcomingDates={[new Date('2026-12-01T18:00:00Z')]}
        />
      </QueryClientProvider>,
    )
  })

  return root
}

const frame = () => container.querySelector('iframe') as HTMLIFrameElement
const register = () => container.querySelector<HTMLButtonElement>('button[type="submit"]')
const blockedMessage = () =>
  [...container.querySelectorAll('[role="alert"]')].find((node) =>
    node.textContent?.includes('common.form_errors.captcha_blocked'),
  )
const tryAgain = () =>
  [...container.querySelectorAll('button')].find(
    (node) => node.textContent === 'common.errors.retry',
  )
/** The line under Register, which says what the challenge is waiting for. */
const registerNote = () => container.querySelector('p[aria-live="polite"]')?.textContent

describe('RegistrationForm when the security check fails', () => {
  it('says why, keeps Register off and offers Try again', async () => {
    const root = await mountForm()

    // Before the challenge answers, the line under Register says what it is waiting for. This is
    // the half that makes the blocked assertion below non-vacuous.
    expect(registerNote()).toBe('registration.form.checking')

    await act(async () => sendFromFrame(frame(), { type: 'error' }))

    expect(blockedMessage()).toBeDefined()
    expect(register()?.disabled).toBe(true)
    expect(tryAgain()).toBeDefined()
    // ...and says it ONCE. A second line under the button repeated the Alert above it word for
    // word, so the blocked state leaves it empty (#559).
    expect(registerNote()).toBe('')

    await act(async () => root.unmount())
  })

  it('mounts a fresh challenge on Try again, and Register works once it solves', async () => {
    const root = await mountForm()
    const first = frame()

    await act(async () => sendFromFrame(first, { type: 'error' }))
    await act(async () => tryAgain()?.click())

    expect(frame()).not.toBe(first)
    expect(blockedMessage()).toBeUndefined()

    await act(async () => challengeFrameStub(container).solve())

    expect(blockedMessage()).toBeUndefined()
    expect(register()?.disabled).toBe(false)

    await act(async () => root.unmount())
  })
})
