// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'

import { Drawer, DrawerContent } from './Drawer'

import { publishLayer, setFrame } from '@/lib/overlay'

/**
 * Which box vaul measures snap points against (issue #161) — jsdom, because the defect is an
 * agreement with a library that no pure test can see, and it shipped through lint, typecheck and
 * 1263 green unit specs. jsdom reports 0 for every rect, so rather than the offsets this asserts
 * vaul's own `data-vaul-custom-container`, which is the one input that arithmetic reads.
 */

let cleanup: (() => void) | null = null

afterEach(() => {
  cleanup?.()
  cleanup = null
  setFrame(null)
  publishLayer(null)
  document.body.innerHTML = ''
})

function mount(element: React.ReactElement) {
  const host = document.createElement('div')

  document.body.append(host)
  const root = createRoot(host)

  act(() => root.render(element))
  cleanup = () => act(() => root.unmount())

  return host
}

const sheet = () => document.querySelector('[data-vaul-drawer]')

describe('Drawer — the box vaul measures', () => {
  it('measures the window when no measurement box is given', () => {
    mount(
      <Drawer direction="bottom" snapPoints={['80px', '300px', 0.97]}>
        <DrawerContent aria-label="Test sheet">content</DrawerContent>
      </Drawer>,
    )

    // 'false' is vaul recording that it fell through to `window.innerHeight`.
    // That is the correct reference for every mount outside a frame.
    expect(sheet()?.getAttribute('data-vaul-custom-container')).toBe('false')
  })

  it('does NOT measure the portal target, which may generate no box at all', () => {
    // The theme root, as `Widget.tsx` renders it embedded.
    const themeRoot = document.createElement('div')

    themeRoot.style.display = 'contents'
    document.body.append(themeRoot)
    publishLayer(themeRoot)

    mount(
      <Drawer direction="bottom" snapPoints={['80px', '300px', 0.97]}>
        <DrawerContent aria-label="Test sheet">content</DrawerContent>
      </Drawer>,
    )

    // Portalling into an element must not make it the measurement reference. If
    // this flips to 'true', a phone-width map embed's sheet inverts, and nothing
    // else in the lane reports it.
    expect(sheet()?.getAttribute('data-vaul-custom-container')).toBe('false')
  })

  it('measures the frame when the widget has one', () => {
    const frame = document.createElement('div')

    frame.setAttribute('data-sy-frame', '')
    document.body.append(frame)
    setFrame(frame)

    mount(
      <Drawer direction="bottom" snapPoints={['80px', '300px', 0.97]}>
        <DrawerContent aria-label="Test sheet">content</DrawerContent>
      </Drawer>,
    )

    // The case that needs a container: a frame is shorter than the window. The
    // host's header does this for the expanded dialog, which starts below it. So
    // a fractional snap measured against the window overruns its clip.
    expect(sheet()?.getAttribute('data-vaul-custom-container')).toBe('true')
  })
})
