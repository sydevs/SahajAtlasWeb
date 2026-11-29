// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { EventHeader } from './EventHeader'

import { Drawer, DrawerContent } from '@/components/atoms/Drawer'

/**
 * A class's title names the drawer it opens in (#533), and only once it has arrived: before, the
 * header draws bars and no heading, and a claim then would point the dialog at nothing.
 */
let cleanup: (() => void) | null = null

afterEach(() => {
  cleanup?.()
  cleanup = null
  document.body.innerHTML = ''
})

function dialogName(title?: string): string {
  const host = document.createElement('div')

  document.body.append(host)
  const root = createRoot(host)

  act(() =>
    root.render(
      <Drawer open>
        <DrawerContent aria-label="Fallback">
          <EventHeader title={title} />
        </DrawerContent>
      </Drawer>,
    ),
  )
  cleanup = () => act(() => root.unmount())

  const id = document.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby')

  return (id && document.getElementById(id)?.textContent) || ''
}

describe('EventHeader — the drawer it names', () => {
  it("names the drawer by the class's title", () => {
    expect(dialogName('Evening Meditation at The Hut')).toBe('Evening Meditation at The Hut')
  })

  it('leaves the drawer its own name while the title is on its way', () => {
    expect(dialogName()).toBe('Fallback')
  })
})
