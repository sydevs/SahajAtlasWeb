// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapbox } from './use-mapbox'

import { useCameraSettled } from '@/config/store'

const mapbox = vi.hoisted(() => ({
  flyTo: vi.fn(),
  fitBounds: vi.fn(),
  easeTo: vi.fn(),
  cameraForBounds: () => undefined,
  getCenter: () => ({ lng: 0, lat: 0 }),
  getZoom: () => 3,
}))

vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({ mapbox }) }))

let camera: ReturnType<typeof useMapbox>

function Probe({ pace }: { pace?: number }) {
  camera = useMapbox(pace)

  return null
}

const mount = async (pace?: number) => {
  const root = createRoot(document.createElement('div'))

  await act(async () => root.render(<Probe pace={pace} />))

  return root
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.clearAllMocks()
  // Past the session's first command, which jumps rather than moves.
  useCameraSettled.getState().markSettled()
})

afterEach(() => useCameraSettled.getState().forgetSettled())

// The inline map moves at twice the tuned pace; every other map keeps it.
describe('useMapbox — pace', () => {
  it.each([
    [undefined, 1, 500],
    [2, 2, 250],
  ])('at pace %s flies at speed %s and eases over %sms', async (pace, speed, duration) => {
    const root = await mount(pace)

    camera.flyTo([14.4, 50.1], 9)
    camera.fitBounds([0, 0, 1, 1])
    camera.moveMap({ zoom: 1 })

    expect(mapbox.flyTo.mock.calls[0][0]).toMatchObject({ speed })
    expect(mapbox.fitBounds.mock.calls[0][1]).toMatchObject({ speed })
    expect(mapbox.easeTo.mock.calls[0][0]).toMatchObject({ duration })
    await act(async () => root.unmount())
  })
})
