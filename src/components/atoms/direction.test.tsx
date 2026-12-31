// @vitest-environment jsdom
import { act } from 'react'
import { type Root, createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { DirectionProvider, useDirection } from './direction'
import { Menu } from './Menu'
import { Select } from './Select'
import { ToggleGroup } from './ToggleGroup'

import i18n from '@/config/i18n'
import { setThemeRoot } from '@/hooks/use-theme'
import Providers from '@/providers'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Radix answers to this context through its own copy of the package, so a second version in the
// tree would leave it reading `ltr` with nothing failing but the layout.

let host: HTMLElement
let root: Root

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  setThemeRoot(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  setThemeRoot(null)
  document.body.innerHTML = ''
})

const options = ['a', 'b', 'c'].map((value) => ({ value, label: value }))

describe('the providers', () => {
  it('follow the page language, as it changes', async () => {
    const Probe = () => <p>{useDirection()}</p>

    await act(async () =>
      root.render(
        <Providers>
          <Probe />
        </Providers>,
      ),
    )
    expect(host.textContent).toBe('ltr')

    // Copy first: until a language's own words land the page still reads English, left to right.
    i18n.addResourceBundle('ar', 'translation', { countries: { title: 'x' } })
    await act(async () => i18n.changeLanguage('ar'))
    expect(host.textContent).toBe('rtl')

    await act(async () => i18n.changeLanguage('en'))
    expect(host.textContent).toBe('ltr')
  })
})

describe('right to left', () => {
  it('lays a toggle row out from the right, and the left arrow steps forward', async () => {
    await act(async () =>
      root.render(
        <DirectionProvider dir="rtl">
          <ToggleGroup aria-label="Row" defaultValue="a" options={options} type="single" />
        </DirectionProvider>,
      ),
    )

    const [first, second] = host.querySelectorAll('button')

    expect(first.parentElement?.dir).toBe('rtl')

    await act(async () => {
      first.focus()
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
      // Radix moves the focus on the next task.
      await new Promise((resolve) => setTimeout(resolve))
    })
    expect(document.activeElement).toBe(second)
  })

  it('lays a menu out from the right', async () => {
    await act(async () =>
      root.render(
        <DirectionProvider dir="rtl">
          <Menu defaultOpen>
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Content>
              <Menu.Item>One</Menu.Item>
            </Menu.Content>
          </Menu>
        </DirectionProvider>,
      ),
    )

    expect(document.querySelector<HTMLElement>('[role="menu"]')?.dir).toBe('rtl')
  })

  it('lays a select out from the right', async () => {
    await act(async () =>
      root.render(
        <DirectionProvider dir="rtl">
          <Select aria-label="Pick" options={options} />
        </DirectionProvider>,
      ),
    )

    expect(host.querySelector<HTMLElement>('[role="combobox"]')?.dir).toBe('rtl')
  })
})
