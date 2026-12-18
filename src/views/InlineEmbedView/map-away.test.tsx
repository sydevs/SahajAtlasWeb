// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapScrolledAway } from './map-away'

// Whether "Show map" shows is a re-render on what an IntersectionObserver reports, which only a
// mounted hook shows. The observer is stubbed: jsdom has none, and the test places the two boxes and has it report.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Report = (entries: unknown[]) => void

let report: Report = () => {}
let rootMargin: string | undefined
const disconnect = vi.fn()

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: Report, options?: { rootMargin?: string }) {
        report = callback
        rootMargin = options?.rootMargin
      }
      observe() {}
      disconnect = disconnect
    },
  )
})

afterEach(() => vi.unstubAllGlobals())

// The host's header covers HEADER_TOP px of the window.
const HEADER_TOP = 64
const SCREEN = window.innerHeight

const map = document.createElement('div')
const end = document.createElement('div')
let away: boolean | undefined

// jsdom lays nothing out, so each case places the two boxes, then has the observer report.
const place = (mapBottom: number, endTop: number) => {
  map.getBoundingClientRect = () => ({ bottom: mapBottom }) as DOMRect
  end.getBoundingClientRect = () => ({ top: endTop }) as DOMRect
  act(() => report([]))
}

function Probe({ enabled }: { enabled: boolean }) {
  away = useMapScrolledAway(map, end, HEADER_TOP, enabled)

  return null
}

describe('useMapScrolledAway', () => {
  it('turns on once the map has gone up under the header with the list running on, and off again', () => {
    const root = createRoot(document.createElement('div'))

    place(300, 3000)
    act(() => root.render(<Probe enabled />))
    expect(rootMargin).toBe(`-${HEADER_TOP}px 0px 0px 0px`)
    expect(away).toBe(false)

    // Under the host's header counts as gone.
    place(HEADER_TOP, 2000)
    expect(away).toBe(true)

    place(HEADER_TOP + 1, 2000)
    expect(away).toBe(false)

    // The whole widget scrolled past.
    place(-3000, -100)
    expect(away).toBe(false)

    act(() => root.unmount())
    expect(disconnect).toHaveBeenCalled()
  })

  it('stays until the list foot comes on screen, then goes', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    place(0, SCREEN)
    expect(away).toBe(true)

    place(0, SCREEN - 1)
    expect(away).toBe(false)

    act(() => root.unmount())
  })

  it('stays off while the map is still below the screen, with the widget above it in view', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    // A widget low on its page: its heading and search show, the map strip and the list do not.
    place(SCREEN + 300, SCREEN + 3000)
    expect(away).toBe(false)

    act(() => root.unmount())
  })

  it('stays off where it is not wanted — two columns, no map, a view with its own footer', () => {
    const root = createRoot(document.createElement('div'))

    place(0, 3000)
    act(() => root.render(<Probe enabled={false} />))
    expect(away).toBe(false)

    act(() => root.unmount())
  })
})
