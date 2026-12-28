// @vitest-environment jsdom
import type { ListingDraft, PickedPlace } from '@/lib/event-submission'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { usePickedPlaceOnMap } from './use-picked-place'

import { useViewState } from '@/config/store'
import { MapControllerContext, type MapController } from '@/hooks/use-map-controller'
import { emptyDraft } from '@/lib/event-submission'

// What the map is told is a sequence of effects across renders, which only a mounted hook shows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const place = (latitude: number, longitude: number): PickedPlace => ({
  label: 'Here',
  latitude,
  longitude,
  location: {},
})

const controller = (): MapController => ({
  hasMap: true,
  frameRegion: vi.fn(),
  frameEvent: vi.fn(),
  highlightEvent: vi.fn(),
  framePlace: vi.fn(),
  movePlace: vi.fn(),
  frameSearch: vi.fn(),
  restore: vi.fn(),
  reset: vi.fn(),
})

function Probe({ draft }: { draft: ListingDraft | null }) {
  usePickedPlaceOnMap(draft)

  return null
}

function mount() {
  const root = createRoot(document.createElement('div'))
  const render = (map: MapController, draft: ListingDraft | null) =>
    act(() =>
      root.render(
        <MapControllerContext.Provider value={map}>
          <Probe draft={draft} />
        </MapControllerContext.Provider>,
      ),
    )

  return { render, unmount: () => act(() => root.unmount()) }
}

describe('usePickedPlaceOnMap', () => {
  beforeEach(() => {
    useViewState.setState({ zoom: 6, latitude: 51.5, longitude: -0.1, selection: null })
  })

  it('frames nothing until the place is set, then selects and flies to it as a pin', () => {
    const map = controller()
    const { render, unmount } = mount()
    const draft = emptyDraft('Europe/London')

    render(map, draft)
    expect(map.framePlace).not.toHaveBeenCalled()

    render(map, { ...draft, address: place(51.52, -0.12) })
    expect(map.framePlace).toHaveBeenCalledWith({
      latitude: 51.52,
      longitude: -0.12,
    })

    unmount()
  })

  it("marks an online class's city as an online class's marker", () => {
    const map = controller()
    const { render, unmount } = mount()

    render(map, { ...emptyDraft('Europe/London'), eventType: 'online', city: place(48.85, 2.35) })
    expect(map.framePlace).toHaveBeenCalledWith({
      latitude: 48.85,
      longitude: 2.35,
      kind: 'online',
    })

    unmount()
  })

  it('gives the page its camera back when the flow closes, and only after framing', () => {
    const map = controller()
    const { render, unmount } = mount()
    const draft = emptyDraft('Europe/London')

    render(map, draft)
    render(map, { ...draft, address: place(51.52, -0.12) })
    unmount()

    expect(map.restore).toHaveBeenCalledTimes(1)
    expect(map.restore).toHaveBeenCalledWith(
      expect.objectContaining({ zoom: 6, latitude: 51.5, longitude: -0.1, selection: null }),
    )

    const untouched = controller()
    const second = mount()

    second.render(untouched, draft)
    second.unmount()
    expect(untouched.restore).not.toHaveBeenCalled()
  })

  it('gives the camera back when the place is cleared, keeping the first snapshot across moves', () => {
    const map = controller()
    const { render, unmount } = mount()
    const draft = emptyDraft('Europe/London')

    render(map, { ...draft, address: place(51.52, -0.12) })
    useViewState.setState({ zoom: 15, latitude: 51.52, longitude: -0.12 })
    render(map, { ...draft, address: place(51.53, -0.13) })
    render(map, draft)

    expect(map.restore).toHaveBeenCalledWith(expect.objectContaining({ zoom: 6, latitude: 51.5 }))
    unmount()
    expect(map.restore).toHaveBeenCalledTimes(1)
  })

  // The visitor's own pin writes these coordinates (#634), and `framePlace` flies to EVENT_ZOOM,
  // so framing on them would pull this map back and rezoom it on every nudge.
  it('moves the highlighted pin with the visitor’s own, and does not fly again', () => {
    const map = controller()
    const { render, unmount } = mount()
    const draft = emptyDraft('Europe/London')

    render(map, { ...draft, address: place(51.52, -0.12) })
    render(map, { ...draft, address: place(51.521, -0.1201) })

    expect(map.framePlace).toHaveBeenCalledTimes(1)
    expect(map.framePlace).toHaveBeenCalledWith({ latitude: 51.52, longitude: -0.12 })
    expect(map.movePlace).toHaveBeenCalledExactlyOnceWith({ latitude: 51.521, longitude: -0.1201 })

    // A different address still frames: the pick is what the camera follows.
    render(map, { ...draft, address: { ...place(48.85, 2.35), label: 'Somewhere else' } })
    expect(map.framePlace).toHaveBeenLastCalledWith({ latitude: 48.85, longitude: 2.35 })

    unmount()
  })

  it('does not fly again when only the controller changes, as a sheet drag makes it', () => {
    const first = controller()
    const { render, unmount } = mount()
    const draft = { ...emptyDraft('Europe/London'), address: place(51.52, -0.12) }

    render(first, draft)
    const next = controller()

    render(next, draft)
    expect(first.framePlace).toHaveBeenCalledTimes(1)
    expect(next.framePlace).not.toHaveBeenCalled()

    unmount()
    expect(next.restore).toHaveBeenCalledTimes(1)
  })
})
