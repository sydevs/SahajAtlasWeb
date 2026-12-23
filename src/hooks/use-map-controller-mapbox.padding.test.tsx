// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapboxControllerProvider } from './use-map-controller-mapbox'

import { useMapTopCover } from '@/config/store'
import { usePaddingState } from '@/hooks/use-mapbox'

// The camera is not driven here, only its padding: the provider writes it from what covers the
// map, and `TopFilters` is what publishes the floating filter row's own cover.
vi.mock('react-map-gl/mapbox', () => ({ useMap: () => ({ mapbox: undefined }) }))
vi.mock('@/hooks/use-online-places', () => ({ useOnlinePlaces: () => undefined }))

let root: ReturnType<typeof createRoot>

const mount = async () => {
  root = createRoot(document.createElement('div'))
  await act(async () => root.render(<MapboxControllerProvider>{null}</MapboxControllerProvider>))
}

const top = () => usePaddingState.getState().padding.top

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(async () => {
  await act(async () => root.unmount())
  useMapTopCover.getState().setTop(null)
  usePaddingState.setState(usePaddingState.getInitialState())
})

describe('the camera keeps clear of the filter row floating over the map', () => {
  it('pads the top by the margin alone while nothing floats there', async () => {
    await mount()

    expect(top()).toBe(20)
  })

  it('adds what the row publishes, so a fit, a fly and isPointVisible all clear those buttons', async () => {
    useMapTopCover.getState().setTop(52)
    await mount()

    expect(top()).toBe(72)
  })

  it('gives the margin back when the row goes', async () => {
    useMapTopCover.getState().setTop(52)
    await mount()
    await act(async () => useMapTopCover.getState().setTop(null))

    expect(top()).toBe(20)
  })
})
