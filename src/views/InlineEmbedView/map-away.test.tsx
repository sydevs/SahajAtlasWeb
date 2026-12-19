// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapScrolledAway } from './map-away'

// Whether "Show map" shows is a re-render on what IntersectionObservers report, which only a
// mounted hook shows. The observer is stubbed: jsdom has none, and the test drives its reports.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Report = (entries: { isIntersecting: boolean }[]) => void

const watching = new Map<Element, { report: Report; options?: IntersectionObserverInit }>()
const disconnect = vi.fn()

beforeEach(() => {
  watching.clear()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: Report,
        private options?: IntersectionObserverInit,
      ) {}
      observe(target: Element) {
        watching.set(target, { report: this.callback, options: this.options })
      }
      disconnect = disconnect
    },
  )
})

afterEach(() => vi.unstubAllGlobals())

const HEADER_TOP = 64

const map = document.createElement('div')
const end = document.createElement('div')
let away: boolean | undefined

// Each box is reported against its own line: the map's is the header's foot, with everything
// below it counting as shown; the foot's is the screen's bottom, with everything above it shown.
const report = (target: Element, isIntersecting: boolean) =>
  act(() => watching.get(target)?.report([{ isIntersecting }]))

function Probe({ enabled }: { enabled: boolean }) {
  away = useMapScrolledAway(map, end, HEADER_TOP, enabled)

  return null
}

describe('useMapScrolledAway', () => {
  it('holds the map to the header line and the foot to the screen bottom, each past the far edge', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    expect(watching.get(map)?.options?.rootMargin).toBe(`-${HEADER_TOP}px 0px 100000px 0px`)
    expect(watching.get(end)?.options?.rootMargin).toBe('100000px 0px 0px 0px')
    expect(watching.get(map)?.options?.root).toBe(document)

    act(() => root.unmount())
    expect(disconnect).toHaveBeenCalledTimes(2)
  })

  it('turns on once the map has gone up with the list running on, and off as it comes back', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    report(map, true)
    report(end, false)
    expect(away).toBe(false)

    report(map, false)
    expect(away).toBe(true)

    report(map, true)
    expect(away).toBe(false)

    act(() => root.unmount())
  })

  it('stays until the list foot comes on screen, then goes', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled />))
    report(map, false)
    report(end, false)
    expect(away).toBe(true)

    report(end, true)
    expect(away).toBe(false)

    act(() => root.unmount())
  })

  it('stays off where it is not wanted — two columns, no map, a view with its own footer', () => {
    const root = createRoot(document.createElement('div'))

    act(() => root.render(<Probe enabled={false} />))
    expect(watching.size).toBe(0)
    expect(away).toBe(false)

    act(() => root.unmount())
  })
})
