// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { Menu } from './Menu'

import { setThemeRoot } from '@/hooks/use-theme'
import { readSourceWithoutComments, sourceFiles } from '@/test-support/source-tree'

/**
 * The menu parts, mounted open. **jsdom, because an open Radix portal is the only place these
 * assertions exist**: under `renderToStaticMarkup` a closed menu renders nothing and an open one
 * throws, so an SSR spec could only assert the trigger, while the contract here is what the
 * surface and its rows carry once open (`docs/testing.md`, "A CLOSED portal renders nothing").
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

// Safari on iOS 27 sends a touch's `mousedown` even after the trigger cancels its `pointerdown`. Its
// default action focuses the nearest focusable ancestor, such as Wix's `<main tabindex="-1">`, and
// Radix closes a menu when focus lands outside it. jsdom runs no such default action, so `touch`
// stands in for the browser's.
describe('a touch on the trigger', () => {
  const touch = (trigger: HTMLElement, page: HTMLElement) => {
    const press = (type: string) =>
      trigger.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))

    act(() => void press('pointerdown'))
    act(() => {
      if (press('mousedown')) page.focus()
    })
  }

  it('leaves the menu open once the finger lifts, and closes it on the next touch', () => {
    const root = open(
      <main tabIndex={-1}>
        <Menu>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Content>
            <Menu.Item>Closest</Menu.Item>
          </Menu.Content>
        </Menu>
      </main>,
    )
    const page = root.querySelector('main')!
    const trigger = root.querySelector('button')!

    touch(trigger, page)
    expect(surface(root)).not.toBeNull()

    // The closing press keeps its default, so focus goes where the browser puts it.
    touch(trigger, page)
    expect(surface(root)).toBeNull()
    expect(document.activeElement).toBe(page)
  })
})

describe('the parts the compound publishes', () => {
  it('publishes only the parts a menu renders', () => {
    // A part nothing composes drifts away from the rows beside it with every gate green — a radio
    // row and a separator did, rendered by this spec and the story alone. `sourceFiles()` leaves
    // both out, so a part with no app call site fails here, as an unused glyph does in
    // `Icons.usage.test.tsx`.
    const parts = Object.keys(Menu)
    const callers = sourceFiles()
      .map((relative) => readSourceWithoutComments(relative))
      .join('\n')

    expect(parts).not.toEqual([])
    for (const part of parts) expect(callers, part).toContain(`<Menu.${part}`)
  })
})
