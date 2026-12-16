// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { Menu } from './Menu'

import { setThemeRoot } from '@/hooks/use-theme'

/**
 * The menu parts, mounted open.
 *
 * **jsdom, because an open Radix portal is the only place these assertions exist.** Under
 * `renderToStaticMarkup` a closed menu renders nothing at all and an open one throws, so an SSR
 * spec could only assert the trigger — and the whole contract here is what the surface and its
 * rows carry once the menu is open (`docs/testing.md`, "A CLOSED portal renders nothing").
 */

let cleanup: (() => void) | null = null

afterEach(() => {
  cleanup?.()
  cleanup = null
  setThemeRoot(null)
  document.body.innerHTML = ''
})

function open(node: React.ReactNode) {
  const wrapper = document.createElement('div')

  document.body.append(wrapper)
  setThemeRoot(wrapper)

  const host = document.createElement('div')

  wrapper.append(host)

  const root = createRoot(host)

  act(() => root.render(node))
  cleanup = () => act(() => root.unmount())

  return wrapper
}

const surface = (root: HTMLElement) => root.querySelector<HTMLElement>('[role="menu"]')
const rows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[role="menuitem"]')]

describe('a menu opened from the parts', () => {
  it('takes its surface and its rows from the one recipe', () => {
    const root = open(
      <Menu defaultOpen>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Content align="start">
          <Menu.Item>Google Calendar</Menu.Item>
        </Menu.Content>
      </Menu>,
    )

    expect(surface(root)?.className).toContain('rounded-2xl border border-divider')
    expect(surface(root)?.className).toContain('min-w-44')
    expect(rows(root)[0]?.className).toContain('data-[highlighted]:bg-primary-3')
    expect(rows(root)[0]?.className).toContain('items-center gap-2 px-2')
  })

  it('carries the root’s variants to every part, so no caller repeats one', () => {
    const root = open(
      <Menu defaultOpen rows="stacked">
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Content>
          <Menu.Label>Priya</Menu.Label>
          <Menu.Item>Download .ics</Menu.Item>
        </Menu.Content>
      </Menu>,
    )

    expect(surface(root)?.className).toContain('min-w-56')
    expect(rows(root)[0]?.className).toContain('flex-col items-start px-3')
    expect(root.textContent).toContain('Priya')
  })
})

// A part nothing composes drifts away from the rows beside it with every gate green — a radio row
// and a separator did, rendered by this file and the story alone. So the surface is a closed list.
describe('the compound', () => {
  it('publishes the parts the app renders, and no more', () => {
    expect(Object.keys(Menu)).toEqual(['Trigger', 'Content', 'Item', 'Label'])
  })
})

// Every menu opens inside a vaul drawer, where a modal menu's body pointer-events trap fights the
// sheet's own drag. So the atom defaults to non-modal, and a caller asks for Radix's modal by name.
describe('modal', () => {
  const opened = (modal?: boolean) => {
    open(
      <Menu defaultOpen modal={modal}>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Content>
          <Menu.Item>Closest</Menu.Item>
        </Menu.Content>
      </Menu>,
    )

    return document.body.style.pointerEvents
  }

  it('leaves the page under the menu usable by default', () => {
    expect(opened()).not.toBe('none')
  })

  it('traps the page only when a caller asks for it', () => {
    expect(opened(true)).toBe('none')
  })
})
