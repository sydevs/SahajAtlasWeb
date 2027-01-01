// @vitest-environment jsdom
//
// A DOM, because the property under test is when an effect fires as two caches fill in after
// mount: an online class's page frames its place once the feed and the region tree have both
// loaded, and must not frame its region first and then fly again.
import type { MapController } from '@/hooks/use-map-controller'
import type { Event, GeoFeature, RegionNode } from '@/types'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MapControllerContext } from '@/hooks/use-map-controller'
import { useFrameEventOnTop } from '@/views/shared'
import { regionsQuery } from '@/config/api'

vi.mock('@/hooks/use-locale', async () => (await import('@/test-support/mock-locale')).mockLocale())

const LEEDS = { id: 3, slug: 'leeds', level: 'city', parent: null, webPath: '/leeds' }
const FRAMEABLE = { slug: 'leeds', bounds: [-1.6, 53.7, -1.5, 53.9], level: 'city' }

const online = { id: 20, eventType: 'online', region: { id: 3, slug: 'leeds' } } as Event
const feed = { features: [{ geometry: null, properties: online }] as unknown as GeoFeature[] }

let container: HTMLDivElement
let client: QueryClient

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  // Nothing here may reach a network: a read the cache cannot answer stays pending.
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  client.setQueryData(['region', 'leeds', 'en'], FRAMEABLE)
})

afterEach(() => {
  container.remove()
  vi.unstubAllGlobals()
})

const controller = () =>
  ({
    hasMap: true,
    frameEvent: vi.fn(),
    frameRegion: vi.fn(),
    restore: vi.fn(),
  }) as unknown as MapController & {
    frameEvent: ReturnType<typeof vi.fn>
    frameRegion: ReturnType<typeof vi.fn>
  }

function EventLike({ event }: { event: Event }) {
  useFrameEventOnTop(event)

  return null
}

const mount = (map: MapController, event: Event) => {
  const root = createRoot(container)

  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <MapControllerContext.Provider value={map}>
          <MemoryRouter initialEntries={['/leeds/20']}>
            <EventLike event={event} />
          </MemoryRouter>
        </MapControllerContext.Provider>
      </QueryClientProvider>,
    )
  })

  return root
}

// React Query hands a cache write to its observers on a timer, so wait one out.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

const load = async (regions: RegionNode[]) => {
  client.setQueryData(['geojson', 'en'], feed)
  client.setQueryData(regionsQuery('en').queryKey, regions)
  await settle()
}

describe('useFrameEventOnTop, for an online class', () => {
  it('waits for its place, then frames it once, never its region first', async () => {
    const map = controller()
    const root = mount(map, online)

    await settle()

    expect(map.frameRegion).not.toHaveBeenCalled()
    expect(map.frameEvent).not.toHaveBeenCalled()

    await load([{ ...LEEDS, latitude: 53.8, longitude: -1.55 } as RegionNode])

    expect(map.frameEvent).toHaveBeenCalledTimes(1)
    expect(map.frameEvent).toHaveBeenCalledWith(online, { isEntry: true })
    expect(map.frameRegion).not.toHaveBeenCalled()

    act(() => root.unmount())
  })

  it('stops waiting and frames its region on entry when the region tree fails', async () => {
    const map = controller()
    const root = mount(map, online)

    client.setQueryData(['geojson', 'en'], feed)
    await act(() =>
      client
        .fetchQuery({
          queryKey: regionsQuery('en').queryKey,
          queryFn: () => Promise.reject(new Error('down')),
        })
        .catch(() => {}),
    )
    await settle()

    expect(map.frameEvent).not.toHaveBeenCalled()
    expect(map.frameRegion).toHaveBeenCalledWith(FRAMEABLE, { focus: false })

    act(() => root.unmount())
  })

  it('frames its region on entry when it has no place to stand at', async () => {
    const map = controller()
    const root = mount(map, online)

    await load([LEEDS as RegionNode])

    expect(map.frameEvent).not.toHaveBeenCalled()
    expect(map.frameRegion).toHaveBeenCalledWith(FRAMEABLE, { focus: false })

    act(() => root.unmount())
  })
})
