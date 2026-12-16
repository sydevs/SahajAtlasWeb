// @vitest-environment jsdom
import type { ReactNode, RefObject } from 'react'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PinMap } from './PinMap'

/**
 * jsdom, because the subject is a key press over a mounted control, which SSR markup cannot
 * express. react-map-gl stands in for the map — the one boundary — against a projection of
 * exactly 1000 pixels to the degree, in a box of 200 by 180.
 */

const map = vi.hoisted(() => ({
  at: { x: 100, y: 100 },
  project: vi.fn(),
  unproject: vi.fn(),
  getContainer: vi.fn(),
  panBy: vi.fn(),
}))

const mapProps = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))

vi.mock('react-map-gl/mapbox', () => ({
  default: ({
    children,
    ref,
    ...props
  }: {
    children: ReactNode
    ref?: RefObject<unknown>
  } & Record<string, unknown>) => {
    mapProps.current = props
    if (ref) ref.current = { getMap: () => map }

    return <div>{children}</div>
  },
  Marker: ({
    children,
    onDrag,
    onDragEnd,
  }: {
    children: ReactNode
    onDrag: (event: { lngLat: { lng: number; lat: number } }) => void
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
      <button type="button" onClick={() => onDrag({ lngLat: { lng: -0.145, lat: 51.445 } })}>
        dragging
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

  act(() => root.render(<PinMap point={point} onMove={(next) => moved.push(next)} />))

  return root
}

const pin = () => host.querySelector<HTMLButtonElement>('button[aria-label]')
const spoken = () => host.querySelector('[role="status"]')?.textContent ?? ''

const press = (key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })

  act(() => void pin()?.dispatchEvent(event))

  return event
}

beforeEach(() => {
  moved = []
  map.at = { x: 100, y: 100 }
  map.project.mockReset().mockImplementation(() => map.at)
  map.unproject.mockReset().mockImplementation(([x, y]: [number, number]) => ({
    lng: -0.15 + (x - 100) / 1000,
    lat: 51.44 - (y - 100) / 1000,
  }))
  map.getContainer.mockReset().mockReturnValue({ clientWidth: 200, clientHeight: 180 })
  map.panBy.mockReset()
})

afterEach(() => host.remove())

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

  // ⚠ Mapbox's own handler reads the arrow first, from the container the marker sits in, and
  // `preventDefault` does not reach it — so the pin would move 8px and the camera 100.
  it('leaves the map’s own keyboard panning off, and the canvas out of the tab order', () => {
    render()

    expect(mapProps.current.keyboard).toBe(false)

    const canvas = { tabIndex: 0 }

    act(() =>
      (mapProps.current.onLoad as (event: { target: { getCanvas: () => typeof canvas } }) => void)({
        target: { getCanvas: () => canvas },
      }),
    )
    expect(canvas.tabIndex).toBe(-1)
  })

  // vaul claims any downward drag inside the sheet that no control asks for, so without this the
  // pin cannot be dragged down on a phone: the sheet goes instead.
  it('keeps a downward drag of the pin away from the sheet', () => {
    render()
    expect(pin()?.hasAttribute('data-vaul-no-drag')).toBe(true)
  })

  // The camera is otherwise still, so without this the pin walks out of a 180px box for good.
  it('follows a pin nudged towards the edge, and stays put otherwise', () => {
    render()
    press('ArrowUp')
    expect(map.panBy).not.toHaveBeenCalled()

    map.at = { x: 100, y: 45 }
    press('ArrowUp')
    expect(map.panBy).toHaveBeenCalledWith([0, -8], { duration: 0 })
  })

  // The atlas map's highlighted pin follows this one, so it needs every position, not the last.
  it('reports each position of a drag, and speaks none until it ends', () => {
    render()
    act(() => void host.querySelectorAll('button')[2]?.click())

    expect(moved).toEqual([{ latitude: 51.445, longitude: -0.145 }])
    expect(spoken()).toBe('')
  })

  it('says the pin landed, after a key and after a drag', () => {
    render()
    expect(spoken()).toBe('')

    press('ArrowRight')
    expect(spoken()).toContain('pin_moved')

    act(() => void host.querySelectorAll('button')[1]?.click())
    expect(moved.at(-1)).toEqual({ latitude: 51.4480021, longitude: -0.1419947 })
  })
})
