// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapScrolledAway } from './map-away'

// Whether "Show map" shows is a re-render on what an IntersectionObserver reports, which only a
// mounted hook shows. The observer is stubbed: jsdom has none, and the test drives its entries.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Report = (entries: { target: Element; isIntersecting: boolean }[]) => void

let report: Report
let margin: string | undefined
const disconnect = vi.fn()

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: Report, options?: { rootMargin?: string }) {
        report = callback
        margin = options?.rootMargin
      }
      observe() {}
      disconnect = disconnect
    },
  )
})

afterEach(() => vi.unstubAllGlobals())

const map = document.createElement('div')
const list = document.createElement('div')
let away: boolean | undefined

function Probe({ enabled }: { enabled: boolean }) {
  away = useMapScrolledAway(map, list, 64, enabled)

  return null
}

describe('useMapScrolledAway', () => {
  it('turns on once the map is off screen while the list is on it, and off again', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    // The host's header covers its own height: a map under it counts as gone.
    expect(margin).toBe('-64px 0px 0px 0px')
    expect(away).toBe(false)

    act(() =>
      report([
        { target: map, isIntersecting: false },
        { target: list, isIntersecting: true },
      ]),
    )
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

  it('stays off where it is not wanted — two columns, no map, a view with its own footer', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled={false} />))
    expect(away).toBe(false)

    act(() => root.unmount())
  })
})
