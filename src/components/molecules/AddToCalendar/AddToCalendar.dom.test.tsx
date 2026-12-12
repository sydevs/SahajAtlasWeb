// @vitest-environment jsdom
//
// A DOM, because the menu's rows render into a Radix portal only once it opens, which SSR markup
// cannot reach.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AddToCalendar } from './AddToCalendar'

import { DEFAULT_WIDGET_MODE, WidgetModeContext } from '@/config/mode'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

const firstDate = new Date('2026-07-22T17:30:00Z')

const event = {
  id: 42,
  title: 'Evening Meditation',
  schedule: {
    firstDate,
    firstDate_tz: 'Europe/London',
    endTime: '20:45',
    upcomingDates: [firstDate],
  },
}

let unmount: () => void

afterEach(() => {
  act(() => unmount())
  Reflect.deleteProperty(window, 'SahajAtlasHost')
  document.body.replaceChildren()
})

async function openMenu({ standalone = false } = {}) {
  const container = document.createElement('div')

  document.body.append(container)
  const root = createRoot(container)

  unmount = () => root.unmount()
  await act(async () =>
    root.render(
      <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, standalone }}>
        <AddToCalendar event={event} />
      </WidgetModeContext.Provider>,
    ),
  )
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

  it('is left out in a native app’s WebView', async () => {
    Reflect.set(window, 'SahajAtlasHost', { postMessage: () => undefined })

    const rows = await openMenu({ standalone: true })

    expect(rows).not.toContain('event.actions.download_ics')
    expect(rows).toContain('Outlook.com')
  })

  it('stays in an embed, where a host script may hold that global', async () => {
    Reflect.set(window, 'SahajAtlasHost', { postMessage: () => undefined })

    expect(await openMenu()).toContain('event.actions.download_ics')
  })
})
