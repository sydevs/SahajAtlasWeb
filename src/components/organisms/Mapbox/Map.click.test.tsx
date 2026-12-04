// @vitest-environment jsdom
//
// jsdom, because both properties are about a RE-RENDER: a click handler memoised in one render
// and called after a later one, and whether a store write causes a render at all. SSR markup
// expresses neither (`docs/testing.md`).
import type { MapMouseEvent } from 'react-map-gl/mapbox'

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Mapbox } from './Map'
import { LAYER_IDS } from './layers'

import { useViewState } from '@/config/store'

// Everything the component reads is stubbed at its own hook, with one identity per value, so the
// only things that change between two renders are the ones a case changes on purpose.
const harness = vi.hoisted(() => ({
  renders: 0,
  onClick: undefined as ((event: unknown) => void) | undefined,
  props: {} as Record<string, unknown>,
  moveMap: (() => {}) as (options: unknown) => void,
  navigate: () => {},
  geolocate: () => {},
  filters: {},
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
  locale: { t: (key: string) => key, locale: 'en', formatLocale: 'en-US', languageCode: 'en' },
  // The mapbox-gl instance behind the ref, for what react-map-gl's ref does not forward: the
  // gesture handlers are properties, not methods.
  gl: {
    log: [] as string[],
    cooperative: false,
    live: { scrollZoom: true, dragPan: true } as Record<string, boolean>,
  },
  mapbox: {
    getMap: () => {
      const gl = harness.gl
      const handler = (name: string) => ({
        isEnabled: () => gl.live[name],
        enable: () => {
          gl.live[name] = true
          gl.log.push(`${name} on`)
        },
        disable: () => {
          gl.live[name] = false
          gl.log.push(`${name} off`)
        },
      })

      return {
        scrollZoom: handler('scrollZoom'),
        dragPan: handler('dragPan'),
        getCooperativeGestures: () => gl.cooperative,
        setCooperativeGestures: (on: boolean) => {
          gl.cooperative = on
          gl.log.push(`cooperative ${on}`)
        },
      }
    },
    getCanvas: () => ({ style: {}, tabIndex: 0 }),
    getLanguage: () => 'en',
    getZoom: () => 5,
    getSource: () => ({
      getClusterExpansionZoom: (_id: unknown, done: (error: null, zoom: number) => void) =>
        done(null, 7),
    }),
  },
}))

vi.mock('react-map-gl/mapbox', async () => {
  const { forwardRef } = await import('react')
  const none = () => null

  return {
    // Records the handler the map was last handed, which is the one a click reaches.
    default: forwardRef(function FakeMap(props: { onClick?: (event: unknown) => void }, _ref) {
      harness.renders += 1
      harness.onClick = props.onClick
      harness.props = props

      return null
    }),
    AttributionControl: none,
    GeolocateControl: none,
    Layer: none,
    Popup: none,
    Source: none,
  }
})
vi.mock('@/hooks/use-mapbox', () => ({
  useMapbox: () => ({ mapbox: harness.mapbox, padding: harness.padding, moveMap: harness.moveMap }),
}))
vi.mock('@/hooks/use-atlas-navigate', () => ({ useAtlasNavigate: () => harness.navigate }))
vi.mock('@/hooks/use-locale', () => ({ useLocale: () => harness.locale }))
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ theme: 'light' }) }))
vi.mock('@/hooks/use-filters', () => ({ useEventFilters: () => harness.filters }))
vi.mock('@/hooks/use-region-matcher', () => ({ useRegionMatcher: () => undefined }))
vi.mock('@/hooks/use-region-focus', () => ({
  useRegionFocus: () => null,
  useRegionFocusOptions: (select: (s: { markers: string }) => unknown) =>
    select({ markers: 'normal' }),
}))
vi.mock('./RegionFocus', () => ({ RegionFocusLayers: () => null }))
vi.mock('@/hooks/use-geolocate', () => ({ useGeolocateToSearch: () => harness.geolocate }))
vi.mock('@/hooks/use-event-display', () => ({
  useEventDisplay: () => ({ surfaces: { card: { when: {} } } }),
}))
vi.mock('@/config/responsive', () => ({ useHasRealPointer: () => true }))
vi.mock('@/config/api', () => ({
  eventTitlesQuery: () => ({ queryKey: ['titles'] }),
  geojsonQuery: () => ({ queryKey: ['geojson'] }),
  regionsQuery: () => ({ queryKey: ['regions'] }),
}))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/components/atoms/Button', () => ({ Button: () => null }))
vi.mock('@/components/atoms/Modal', () => ({
  Modal: () => null,
  ModalClose: () => null,
  ModalContent: () => null,
  ModalFooter: () => null,
}))
vi.mock('./markers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./markers')>()),
  registerMarkerImages: () => () => {},
}))

const clusterClick = {
  features: [
    {
      layer: { id: LAYER_IDS.cluster },
      properties: { cluster_id: 1 },
      geometry: { type: 'Point', coordinates: [14.4, 50.1] },
    },
  ],
} as unknown as MapMouseEvent

let container: HTMLDivElement
let root: Root

const render = () => act(async () => root.render(<Mapbox />))

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  harness.renders = 0
  harness.onClick = undefined
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

describe('Mapbox — the cluster click', () => {
  // `useMapbox` hands out a new `moveMap` whenever the camera padding changes, which a sheet snap
  // or a layout flip does with no camera move and no navigation. A handler still holding the old
  // one eases the expansion around a panel that is no longer where the padding says.
  it('expands through the camera move of the current padding, not the one it mounted with', async () => {
    const mounted = vi.fn()
    const current = vi.fn()

    harness.moveMap = mounted
    await render()
    harness.moveMap = current
    await render()

    harness.onClick?.(clusterClick)

    expect(current).toHaveBeenCalledTimes(1)
    expect(current.mock.calls[0][0]).toMatchObject({ center: [14.4, 50.1], zoom: 8 })
    expect(mounted).not.toHaveBeenCalled()
  })
})

describe('Mapbox — the still map', () => {
  const pinClick = {
    features: [
      { layer: { id: LAYER_IDS.unclusteredPoint }, properties: { id: 7, webPath: '/gb/7' } },
    ],
  } as unknown as MapMouseEvent

  // The inline map expands on a tap wherever it lands, a pin included, and takes no gesture.
  it('hands every tap to onTap and turns every gesture off', async () => {
    const onTap = vi.fn()
    const navigate = vi.fn()

    harness.navigate = navigate
    await act(async () => root.render(<Mapbox onTap={onTap} />))

    harness.onClick?.(pinClick)

    expect(onTap).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
    expect(harness.props).toMatchObject({
      boxZoom: false,
      doubleClickZoom: false,
      dragPan: false,
      dragRotate: false,
      keyboard: false,
      scrollZoom: false,
      touchPitch: false,
      touchZoomRotate: false,
    })
  })

  // The other direction: the same instance is reused by the expanded map, which must move.
  it('leaves the gestures and the pin to a map without onTap', async () => {
    const navigate = vi.fn()

    harness.navigate = navigate
    await render()

    harness.onClick?.(pinClick)

    expect(navigate).toHaveBeenCalledWith('/gb/7')
    expect(harness.props.dragPan).toBeUndefined()
    expect(harness.props.scrollZoom).toBeUndefined()
  })

  // An online place holding several classes carries its first class's id, so with no list to open
  // it must open nothing rather than that one class.
  it('opens nothing for an online place of several classes with no list path', async () => {
    const navigate = vi.fn()

    harness.navigate = navigate
    await render()

    harness.onClick?.({
      features: [
        { layer: { id: LAYER_IDS.onlineArea }, properties: { id: 7, webPath: null, count: 3 } },
      ],
    } as unknown as MapMouseEvent)

    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('Mapbox — cooperative gestures', () => {
  beforeEach(() => {
    harness.gl.log = []
    harness.gl.cooperative = false
  })

  // mapbox-gl builds the "Use ⌘ + scroll" notice when a handler is switched on, so flipping the flag
  // alone left Ctrl + wheel throwing on a notice that was never built. A handler that is off stays off.
  it('turns each live handler off and on around the flag, and leaves an idle one alone', async () => {
    harness.gl.live = { scrollZoom: true, dragPan: false }

    await act(async () => root.render(<Mapbox cooperative />))

    expect(harness.gl.log).toEqual(['scrollZoom off', 'cooperative true', 'scrollZoom on'])
    expect(harness.gl.live.dragPan).toBe(false)
  })

  it('touches nothing while the flag already says so', async () => {
    harness.gl.live = { scrollZoom: true, dragPan: true }

    await render()

    expect(harness.gl.log).toEqual([])
  })
})

describe('Mapbox — the hot render path', () => {
  // The map is uncontrolled: it takes no `viewState`, and `onMoveEnd` only mirrors the camera into
  // the store for other readers. Subscribing to that mirror re-rendered the whole map, every
  // source and layer under it, each time the camera stopped.
  it('does not re-render when the camera stops', async () => {
    await render()

    const settled = harness.renders

    await act(async () =>
      useViewState.getState().setViewState({ zoom: 9, latitude: 51.5, longitude: -0.1 }),
    )

    expect(harness.renders).toBe(settled)
  })

  // The other direction, so the case above cannot pass because no store write reaches the fake.
  it('still re-renders for a field it draws', async () => {
    await render()

    const settled = harness.renders

    await act(async () => useViewState.getState().setSelection({ latitude: 50.1, longitude: 14.4 }))

    expect(harness.renders).toBeGreaterThan(settled)
  })
})
