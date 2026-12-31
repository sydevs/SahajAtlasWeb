// @vitest-environment jsdom
//
// jsdom, because the subject is a re-render a camera stop causes, which SSR markup cannot show. The
// geocoder is a custom element that cannot mount here, so a stub records each set of props it is
// handed, and a stand-in map fires `moveend` on demand.
import type { LngLatLike } from '@mapbox/search-js-core'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapSearch } from './MapSearch'

type Props = { map?: unknown; options: { proximity?: LngLatLike | 'ip' } }

const stage = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const camera = { zoom: 5, center: { lng: -0.12, lat: 51.5 } }
  const map = {
    on: (type: string, fn: () => void) => type === 'moveend' && listeners.add(fn),
    off: (type: string, fn: () => void) => type === 'moveend' && listeners.delete(fn),
  }

  return {
    camera,
    listeners,
    props: [] as Props[],
    mapbox: {
      getMap: () => map,
      getZoom: () => camera.zoom,
      getCenter: () => camera.center,
    },
  }
})

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: (props: Props) => {
    stage.props.push(props)

    return null
  },
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/hooks/use-locale', () => ({ useLocale: () => ({ locale: 'en' }) }))
vi.mock('@/hooks/use-served-locale', () => ({ useServedLocale: () => 'en' }))
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: stage.mapbox }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/config/api', () => ({
  default: {},
  clientQuery: () => ({ queryKey: ['client'] }),
  regionsQuery: () => ({ queryKey: ['regions'] }),
}))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot>

const latest = () => stage.props.at(-1)

const stopAt = (zoom: number, center: { lng: number; lat: number }) =>
  act(() => {
    Object.assign(stage.camera, { zoom, center })
    stage.listeners.forEach((fn) => fn())
  })

beforeEach(() => {
  stage.props.length = 0
  Object.assign(stage.camera, { zoom: 5, center: { lng: -0.12, lat: 51.5 } })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  root = createRoot(document.createElement('div'))
  act(() =>
    root.render(
      <MemoryRouter>
        <MapSearch value="" onChange={() => {}} onSelect={() => {}} />
      </MemoryRouter>,
    ),
  )
})

afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

describe('MapSearch and the camera', () => {
  // Bound to a map, the element flies it on a pick, ahead of the framing the pick navigates to,
  // and rewrites `proximity` on every camera stop by a rule of its own.
  it('hands the geocoder no map', () => {
    expect(stage.props.length).toBeGreaterThan(0)
    expect(stage.props.every((props) => !('map' in props))).toBe(true)
  })

  it('biases suggestions toward wherever the camera last stopped', () => {
    expect(latest()?.options.proximity).toEqual({ lng: -0.12, lat: 51.5 })

    stopAt(6, { lng: 14.42, lat: 50.09 })
    expect(latest()?.options.proximity).toEqual({ lng: 14.42, lat: 50.09 })

    stopAt(1, { lng: 0, lat: 0 })
    expect(latest()?.options.proximity).toBe('ip')
  })

  it('stops listening once the field is gone', () => {
    expect(stage.listeners.size).toBe(1)

    act(() => root.unmount())
    root = createRoot(document.createElement('div'))

    expect(stage.listeners.size).toBe(0)
  })
})
