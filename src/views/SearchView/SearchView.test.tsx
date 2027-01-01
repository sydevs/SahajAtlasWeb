// @vitest-environment jsdom
//
// A DOM, because what is under test is where `<Navigate>` lands, which runs in an effect and never
// in SSR markup: an older `/search?region=` link opens that place's own page.
import type { ReactNode } from 'react'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SearchView } from './SearchView'

// The camera the view asks for, recorded: on a legacy link it must ask for none, since the place
// page it redirects to frames its own.
const framed = vi.hoisted(() => ({ calls: 0 }))

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useSuspenseQuery: () => ({
    data: [{ id: 3, slug: 'london', webPath: '/gb/south-east/london' }],
  }),
}))
vi.mock('@/views/MatchingClasses', () => ({ MatchingClasses: () => null }))
vi.mock('@/views/nav', () => ({ BackButton: () => null }))
vi.mock('@/views/shared', () => ({
  CalendarButton: () => null,
  ExpandSheetButton: () => null,
  FilterButton: () => null,
  SearchField: () => null,
  SearchLead: ({ children }: { children: ReactNode }) => children,
  useFrameOnTop: (run: () => void) => run(),
}))
vi.mock('@/hooks/use-map-controller', () => ({
  useMapController: () => ({
    frameSearch: () => {
      framed.calls += 1
    },
  }),
}))

let container: HTMLDivElement | undefined

afterEach(() => container?.remove())

const landing = (entry: string) => {
  const seen = { at: '' }

  framed.calls = 0

  function Probe() {
    const { pathname, search } = useLocation()

    seen.at = pathname + search

    return null
  }

  container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  act(() =>
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        {/* Under a route, so the redirect unmounts the view as it does in the app. */}
        <Routes>
          <Route element={<SearchView />} path="/search" />
          <Route element={null} path="*" />
        </Routes>
        <Probe />
      </MemoryRouter>,
    ),
  )

  return seen.at
}

describe('SearchView — an older link naming a place', () => {
  it("opens the place's own page, keeping the other answers", () => {
    expect(landing('/search?region=london&time=evening')).toBe('/gb/south-east/london?time=evening')
  })

  it('opens the world list, filtered alike, for a place the tree no longer has', () => {
    expect(landing('/search?region=atlantis&time=evening')).toBe('/?time=evening')
  })

  it('frames no camera on the way, and frames one for a searched point', () => {
    landing('/search?region=london&time=evening')
    expect(framed.calls).toBe(0)

    landing('/search?center=-0.1,51.5')
    expect(framed.calls).toBe(1)
  })
})
