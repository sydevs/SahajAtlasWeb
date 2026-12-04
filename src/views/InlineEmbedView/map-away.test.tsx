// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapScrolledAway } from './map-away'

// Whether "Show map" shows is a re-render on what an IntersectionObserver reports, which only a
// mounted hook shows. The observer is stubbed: jsdom has none, and the test drives its entries.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Report = (entries: { target: Element; isIntersecting: boolean }[]) => void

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
  // jsdom lays nothing out: the map strip ends at 300px, and the list runs on below it.
  listRunsTo(3000)
})

afterEach(() => vi.unstubAllGlobals())

// The host's header covers HEADER_TOP px, so the screen the observer reports on is what is left.
const HEADER_TOP = 64
const SCREEN = window.innerHeight - HEADER_TOP

const map = document.createElement('div')
const list = document.createElement('div')
const end = document.createElement('div')
let away: boolean | undefined

map.getBoundingClientRect = () => ({ bottom: 300 }) as DOMRect

const listRunsTo = (top: number) => {
  end.getBoundingClientRect = () => ({ top }) as DOMRect
}

const mapGone = [
  { target: map, isIntersecting: false },
  { target: list, isIntersecting: true },
  { target: end, isIntersecting: false },
]

function Probe({ enabled }: { enabled: boolean }) {
  away = useMapScrolledAway(map, list, end, HEADER_TOP, enabled)

  return null
}

describe('useMapScrolledAway', () => {
  it('turns on once the map is off screen while the list is on it, and off again', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    // The host's header covers its own height: a map under it counts as gone.
    expect(rootMargin).toBe(`-${HEADER_TOP}px 0px 0px 0px`)
    expect(away).toBe(false)

    act(() => report(mapGone))
    expect(away).toBe(true)

    act(() => report([{ target: map, isIntersecting: true }]))
    expect(away).toBe(false)

    // The whole widget scrolled past: the list is gone too.
    act(() => report([{ target: map, isIntersecting: false }]))
    act(() => report([{ target: list, isIntersecting: false }]))
    expect(away).toBe(false)

    act(() => root.unmount())
    expect(disconnect).toHaveBeenCalled()
  })

  it('stays until the list foot comes on screen, then goes', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    act(() => report(mapGone))
    expect(away).toBe(true)

    act(() => report([{ target: end, isIntersecting: true }]))
    expect(away).toBe(false)

    act(() => root.unmount())
  })

  it('never shows on a list that ends within a screen of its map', () => {
    const root = createRoot(document.createElement('div'))

    listRunsTo(300 + SCREEN - 1)
    act(() => root.render(<Probe enabled />))
    act(() => report(mapGone))
    expect(away).toBe(false)

    act(() => root.unmount())
  })

  it('measures that screen as the part the host header leaves', () => {
    const root = createRoot(document.createElement('div'))

    // Between the screen the observer reports on and the window: this list scrolls its map fully
    // under the header with its foot still below the fold, so the button has somewhere to go.
    listRunsTo(300 + SCREEN + 1)
    act(() => root.render(<Probe enabled />))
    act(() => report(mapGone))
    expect(away).toBe(true)

    act(() => root.unmount())
  })

  it('stays off where it is not wanted — two columns, no map, a view with its own footer', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled={false} />))
    expect(away).toBe(false)

    act(() => root.unmount())
  })
})
