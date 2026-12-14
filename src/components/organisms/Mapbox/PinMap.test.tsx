// @vitest-environment jsdom
import type { ReactNode, RefObject } from 'react'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PinMap, pinPrecision } from './PinMap'

/**
 * jsdom, because the subject is a key press over a mounted control: the arrow moves the pin, the
 * page under it does not scroll, and a live region says where the pin landed. SSR markup can
 * express none of the three.
 *
 * react-map-gl stands in for the map — the one boundary — so the arithmetic that turns a key
 * press into a position is this component's own, measured against a projection that is exactly
 * 1000 pixels to the degree.
 */

const map = vi.hoisted(() => ({
  project: vi.fn(() => ({ x: 100, y: 100 })),
  unproject: vi.fn(([x, y]: [number, number]) => ({
    lng: -0.15 + (x - 100) / 1000,
    lat: 51.44 - (y - 100) / 1000,
  })),
}))

vi.mock('react-map-gl/mapbox', () => ({
  default: ({ children, ref }: { children: ReactNode; ref?: RefObject<unknown> }) => {
    if (ref) ref.current = { getMap: () => map }

    return <div>{children}</div>
  },
  Marker: ({
    children,
    onDragEnd,
  }: {
    children: ReactNode
    onDragEnd: (event: { lngLat: { lng: number; lat: number } }) => void
  }) => (
    <div>
      {children}
      <button
        type="button"
        onClick={() => onDragEnd({ lngLat: { lng: -0.1419947, lat: 51.4480021 } })}
      >
        drag
      </button>
    </div>
  ),
}))

const point = { latitude: 51.44, longitude: -0.15 }

let host: HTMLElement
let moved: { latitude: number; longitude: number }[]

const render = () => {
  host = document.createElement('div')
  document.body.append(host)

  const root = createRoot(host)

  act(() =>
    root.render(
      <PinMap
        announce={({ latitude, longitude }) => `moved to ${latitude}, ${longitude}`}
        label="Venue pin"
        point={point}
        onMove={(next) => moved.push(next)}
      />,
    ),
  )

  return root
}

const pin = () => host.querySelector<HTMLButtonElement>('[aria-label="Venue pin"]')
const spoken = () => host.querySelector('[role="status"]')?.textContent ?? ''

const press = (key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })

  act(() => void pin()?.dispatchEvent(event))

  return event
}

beforeEach(() => {
  moved = []
  vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', 'pk.test')
})

afterEach(() => {
  host.remove()
  vi.unstubAllEnvs()
})

describe('the venue pin', () => {
  // WCAG 2.5.7: a pin that only drags cannot be placed without a pointer.
  it('moves by the arrow keys, in the map’s own pixels', () => {
    render()
    press('ArrowRight')
    press('ArrowUp')

    expect(moved).toEqual([
      { latitude: 51.44, longitude: -0.142 },
      { latitude: 51.448, longitude: -0.15 },
    ])
  })

  // The panel this map sits in scrolls, and an arrow is the browser's own way down it.
  it('keeps the arrow from scrolling the panel, and leaves every other key alone', () => {
    render()

    expect(press('ArrowDown').defaultPrevented).toBe(true)
    expect(press('Enter').defaultPrevented).toBe(false)
    expect(moved).toHaveLength(1)
  })

  it('says where the pin landed, after a key and after a drag', () => {
    render()
    expect(spoken()).toBe('')

    press('ArrowRight')
    expect(spoken()).toBe('moved to 51.44, -0.142')

    act(() => void host.querySelectorAll('button')[1]?.click())
    expect(moved.at(-1)).toEqual({ latitude: 51.448, longitude: -0.14199 })
    expect(spoken()).toBe('moved to 51.448, -0.14199')
  })

  // The address keeps the point its own lookup answered, as it did before a pin existed.
  it('draws nothing without a Mapbox token', () => {
    vi.stubEnv('VITE_MAPBOX_ACCESSTOKEN', '')
    render()

    expect(host.innerHTML).toBe('')
  })
})

describe('pinPrecision', () => {
  // A metre is finer than a drag on a phone can place, so neither the stored point nor the
  // readback claims more.
  it('keeps a metre’s worth of each number', () => {
    expect(pinPrecision({ latitude: 51.4480021, longitude: -0.1419947 })).toEqual({
      latitude: 51.448,
      longitude: -0.14199,
    })
  })
})
