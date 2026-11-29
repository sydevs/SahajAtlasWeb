// @vitest-environment jsdom
import { act } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioItem,
  MenuSeparator,
  MenuSubTrigger,
} from './Menu'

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
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <MenuContent align="start">
          <MenuItem>Google Calendar</MenuItem>
        </MenuContent>
      </Menu>,
    )

    expect(surface(root)?.className).toContain('rounded-2xl border border-divider')
    expect(surface(root)?.className).toContain('min-w-44')
    expect(rows(root)[0]?.className).toContain('data-[highlighted]:bg-primary-3')
    expect(rows(root)[0]?.className).toContain('items-center gap-2 px-2')
  })

  it('carries the root’s variants to every part, so no caller repeats one', () => {
    const root = open(
      <Menu defaultOpen submenus rows="stacked">
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <MenuContent>
          <DropdownMenu.Sub>
            <MenuSubTrigger>Language</MenuSubTrigger>
          </DropdownMenu.Sub>
          <MenuLabel>Priya</MenuLabel>
          <MenuSeparator />
          <MenuItem>Download .ics</MenuItem>
        </MenuContent>
      </Menu>,
    )
    const subTrigger = root.querySelector<HTMLElement>('[data-radix-menu-content] [aria-haspopup]')

    expect(surface(root)?.className).toContain('min-w-56')
    expect(rows(root)[0]?.className).toContain('flex-col items-start px-3')
    // `submenus` is the SubTrigger's own tint, and it is why the variant is on the root.
    expect(subTrigger?.className).toContain('data-[state=open]:bg-primary-3')
    expect(root.querySelector('[role="separator"]')?.className).toContain('h-px bg-divider')
    expect(root.textContent).toContain('Priya')
  })

  it('renders one checkmark slot per radio row, and forwards the row its own props', () => {
    const root = open(
      <Menu defaultOpen>
        <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
        <MenuContent>
          <DropdownMenu.RadioGroup value="nl">
            <MenuRadioItem lang="nl" value="nl">
              Nederlands
            </MenuRadioItem>
            <MenuRadioItem lang="fr" value="fr">
              français
            </MenuRadioItem>
          </DropdownMenu.RadioGroup>
        </MenuContent>
      </Menu>,
    )
    const radios = [...root.querySelectorAll<HTMLElement>('[role="menuitemradio"]')]

    expect(radios).toHaveLength(2)
    expect(root.querySelectorAll('.w-4.shrink-0')).toHaveLength(2)
    // The indicator renders for the checked row alone, which is what the fixed-width slot is for.
    expect(radios[0]?.getAttribute('aria-checked')).toBe('true')
    expect(radios[0]?.querySelector('svg')).toBeTruthy()
    expect(radios[1]?.querySelector('svg')).toBeNull()
    expect(radios.map((row) => row.lang)).toEqual(['nl', 'fr'])
  })
})
