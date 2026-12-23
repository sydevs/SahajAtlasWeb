// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapbox } from './use-mapbox'

import { useCameraSettled } from '@/config/store'
import { easeCamera } from '@/lib/camera'

const mapbox = vi.hoisted(() => ({
  flyTo: vi.fn(),
  fitBounds: vi.fn(),
  easeTo: vi.fn(),
  cameraForBounds: () => undefined,
  getContainer: () => ({ clientWidth: 1280, clientHeight: 800 }),
  getCenter: () => ({ lng: 0, lat: 0 }),
  getZoom: () => 3,
}))

vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({ mapbox }) }))

let camera: ReturnType<typeof useMapbox>

function Probe() {
  camera = useMapbox()

  return null
}

let root: ReturnType<typeof createRoot>

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.clearAllMocks()
  // Past the session's first command, which jumps rather than moves.
  useCameraSettled.getState().markSettled()
  root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Probe />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  useCameraSettled.getState().forgetSettled()
})

// One pace and one easing for every move, on the inline and the expanded map alike.
describe('useMapbox — the camera feel', () => {
  it('flies and fits at speed 1.5, on the camera easing', () => {
    camera.flyTo([14.4, 50.1], 9)
    camera.fitBounds([0, 0, 1, 1])

    expect(mapbox.flyTo.mock.calls[0][0]).toMatchObject({ speed: 1.5, easing: easeCamera })
    expect(mapbox.fitBounds.mock.calls[0][1]).toMatchObject({ speed: 1.5, easing: easeCamera })
  })

  it('eases over 500ms at the same pace, unless a caller names its own duration', () => {
    camera.moveMap({ zoom: 1 })
    camera.moveMap({ zoom: 2, duration: 0 })

    expect(mapbox.easeTo.mock.calls[0][0]).toMatchObject({
      duration: 500 / 1.5,
      easing: easeCamera,
    })
    expect(mapbox.easeTo.mock.calls[1][0]).toMatchObject({ duration: 0 })
  })
})
