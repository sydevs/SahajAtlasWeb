// @vitest-environment jsdom
//
// A DOM, because the menu's rows render into a Radix portal only once it opens, which SSR markup
// cannot reach.
import type { EventSchedule } from '@/types'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AddToCalendar } from './AddToCalendar'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

const schedule: EventSchedule = {
  firstDate: new Date('2019-01-02T18:30:00Z'),
  firstDate_tz: 'Europe/Prague',
  endTime: '20:45',
  recurrenceType: 'WEEKLY',
  interval: 1,
  weekdays: ['WE'],
  upcomingDates: [new Date('2026-07-22T17:30:00Z')],
}

const event = { id: 42, title: 'Evening Meditation', schedule, url: 'https://atlas.example/e/42' }

let unmount: () => void

afterEach(() => {
  act(() => unmount())
  Reflect.deleteProperty(window, 'SahajAtlasHost')
  document.body.replaceChildren()
})

async function openMenu() {
  const container = document.createElement('div')

  document.body.append(container)
  const root = createRoot(container)

  unmount = () => root.unmount()
  await act(async () => root.render(<AddToCalendar event={event} />))
  const trigger = document.querySelector('[aria-haspopup="menu"]')!

  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })

  return [...document.querySelectorAll('[role="menuitem"]')].map((row) => row.textContent)
}

describe('AddToCalendar — the .ics row', () => {
  it('is offered in a browser', async () => {
    expect(await openMenu()).toContain('event.actions.download_ics')
  })

  // A WebView cannot save the blob download, so the row would do nothing there.
  it('is left out in a native app’s WebView', async () => {
    Reflect.set(window, 'SahajAtlasHost', { postMessage: () => undefined })

    const rows = await openMenu()

    expect(rows).not.toContain('event.actions.download_ics')
    expect(rows).toContain('Outlook.com')
  })
})
