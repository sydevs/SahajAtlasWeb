// @vitest-environment jsdom
import type { GeolocateControl } from 'mapbox-gl'
import type { PlaceSearch } from '@/lib/shape'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useLocate } from './use-locate'

import { useNearMe } from '@/hooks/use-near-me'
import { LocatorProvider, useLocateState } from '@/hooks/use-locator'

/**
 * The WIRING between the map's control and the place search's "Find my location", through the
 * one locator they share, which the machine's own spec (`lib/locate-machine.test.ts`) cannot
 * reach.
 */

vi.mock('@/hooks/use-locale', async () => (await import('@/test-support/mock-locale')).mockLocale())
vi.mock('@/config/api', () => ({
  geojsonQuery: () => ({ queryKey: ['geojson'], queryFn: () => new Promise(() => {}) }),
}))

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

const FIX = { coords: { latitude: 50.088, longitude: 14.42 } } as GeolocationPosition

type Probe = {
  map?: ReturnType<typeof useLocate>
  /** The shared phase. */
  phase?: string
  nearMe?: ReturnType<typeof useNearMe>
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

/** A GeolocateControl stand-in: `trigger()` starts a request the test answers with `onGeolocate`. */
const control = () => ({ trigger: vi.fn(() => true), once: vi.fn() })

function mount({ map = true, nearMe = true } = {}) {
  const seen: Probe = {}
  const onLocated = vi.fn()
  const onPlace = vi.fn<(place: PlaceSearch) => void>()
  const onRefused = vi.fn()
  const fake = control()

  function MapProbe() {
    const locate = useLocate(onLocated)

    ;(locate.geolocateRef as { current: unknown }).current = fake as unknown as GeolocateControl
    seen.map = locate
    seen.phase = useLocateState().phase

    return null
  }

  function NearMeProbe() {
    seen.nearMe = useNearMe({ naming: false, onPlace, onRefused })

    return null
  }

  const render = (shown: { map: boolean; nearMe: boolean }) =>
    act(() => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <LocatorProvider>
            {shown.map && <MapProbe />}
            {shown.nearMe && <NearMeProbe />}
          </LocatorProvider>
        </QueryClientProvider>,
      )
    })

  render({ map, nearMe })

  return { seen, onLocated, onPlace, onRefused, fake, render }
}

/** Answers the outstanding request through the map control, as Mapbox's `geolocate` event does. */
const answer = async (seen: Probe) => {
  await act(async () => seen.map!.onGeolocate(FIX))
}

/** Refuses it, as Mapbox's `error` event does. */
const refuse = async (seen: Probe) => {
  await act(async () => seen.map!.onError())
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe("the map control as the place search's source", () => {
  it('asks Mapbox once for two presses while the request is out', async () => {
    const { seen, onPlace, fake } = mount()

    act(() => seen.nearMe!.locate())
    act(() => seen.nearMe!.locate())
    expect(fake.trigger).toHaveBeenCalledTimes(1)
    expect(seen.phase).toBe('locating')

    await answer(seen)
    expect(onPlace).toHaveBeenCalledTimes(1)
  })

  it('hands the fix to the place search, not to the map', async () => {
    const { seen, onLocated, onPlace } = mount()

    act(() => seen.nearMe!.locate())
    expect(seen.phase).toBe('locating')
    expect(seen.nearMe!.status).toBe('locating')

    await answer(seen)
    expect(seen.phase).toBe('found')
    expect(seen.nearMe!.status).toBe('idle')
    expect(onPlace).toHaveBeenCalledTimes(1)
    expect(onLocated).not.toHaveBeenCalled()
  })

  it('reports a refusal in the place search, and a late fix still opens the results', async () => {
    const { seen, onLocated, onRefused } = mount()

    act(() => seen.nearMe!.locate())
    await refuse(seen)
    expect(seen.nearMe!.status).toBe('failed')
    expect(onRefused).toHaveBeenCalledTimes(1)

    await answer(seen)
    expect(seen.phase).toBe('found')
    expect(onLocated).toHaveBeenCalledWith(FIX)
  })

  it('drops an answer that arrives after the place search has gone', async () => {
    const { seen, onPlace, render } = mount()

    act(() => seen.nearMe!.locate())
    render({ map: true, nearMe: false })
    await answer(seen)
    expect(seen.phase).toBe('found')
    expect(onPlace).not.toHaveBeenCalled()
  })

  // Mapbox answers nothing once its control has left the map.
  it('fails the request when the map leaves mid-request', async () => {
    const { seen, render } = mount()

    act(() => seen.nearMe!.locate())
    render({ map: false, nearMe: true })
    await act(async () => {})
    expect(seen.nearMe!.status).toBe('failed')
  })
})
