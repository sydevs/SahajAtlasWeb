// @vitest-environment jsdom
//
// A DOM because the tracker is an agreement with react-router's own navigation type: a replace
// settles the landing view, a push ends it, and only a real Router reports which one ran.
import type { NavigationType, Navigator } from 'react-router'

import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Router, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useTrackLandingView } from './use-landing-view'

import { LandingRouteContext } from '@/config/routing'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot>
let navigate: ReturnType<typeof useNavigate>
let landing: string | null | undefined

function Tracker() {
  navigate = useNavigate()
  landing = useTrackLandingView()

  return null
}

/** The widget on `path`, on a page whose bare address shows the landing route `route`. */
const tracker = (path: string, route?: string) => (
  <LandingRouteContext.Provider value={{ route, adopt: () => {} }}>
    <MemoryRouter initialEntries={[path]}>
      <Tracker />
    </MemoryRouter>
  </LandingRouteContext.Provider>
)

const boot = (path: string, route?: string, strict = false) =>
  act(async () =>
    root.render(strict ? <StrictMode>{tracker(path, route)}</StrictMode> : tracker(path, route)),
  )

/**
 * The router's own state, which moves the landing route and the location in one render, as
 * `AtlasRouter` does. `MemoryRouter` queues a navigation apart from the context around it.
 */
const navigator = { createHref: String, go: () => {}, push: () => {}, replace: () => {} }

const show = (path: string, type: 'POP' | 'REPLACE', route?: string) =>
  act(async () =>
    root.render(
      <LandingRouteContext.Provider value={{ route, adopt: () => {} }}>
        <Router
          location={path}
          navigationType={type as NavigationType}
          navigator={navigator as unknown as Navigator}
        >
          <Tracker />
        </Router>
      </LandingRouteContext.Provider>,
    ),
  )

const go = (to: string, replace = false) => act(async () => void navigate(to, { replace }))

beforeEach(() => {
  landing = undefined
  root = createRoot(document.createElement('div'))
})

afterEach(() => act(() => root.unmount()))

describe('the landing view', () => {
  it('is the landing route the bare page shows', async () => {
    await boot('/gb/cambridgeshire', '/gb/cambridgeshire?days=2')

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('matches that route however the address encodes it', async () => {
    await boot('/be/li%C3%A8ge', '/be/liège')

    expect(landing).toBe('/be/li%C3%A8ge')
  })

  it.each([
    ['a visitor’s link elsewhere', '/gb'],
    ['an address with no landing route at all, standalone or a host with no region', undefined],
  ])('is nothing where %s opened it', async (_, route) => {
    await boot('/gb/cambridgeshire', route)

    expect(landing).toBeNull()
    await go('/gb', true)
    expect(landing).toBeNull()
  })

  it('follows the replaces that settle it, such as the region the record names', async () => {
    await boot('/')
    await go('/gb/cambridgeshire', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('follows them under StrictMode too, whose replayed mount reads as a POP', async () => {
    await boot('/', undefined, true)
    await go('/gb/cambridgeshire', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('is nothing for the world list beside a landing route, which is a visitor’s own link', async () => {
    await boot('/', '/gb/cambridgeshire')

    expect(landing).toBeNull()
    await go('/gb', true)
    expect(landing).toBeNull()
  })

  it('follows the home region the record names, which moves the first route as it arrives', async () => {
    await show('/', 'POP')
    await show('/gb/cambridgeshire', 'REPLACE', '/gb/cambridgeshire')

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('lets go of the world list once the record names a home region beside it', async () => {
    await show('/', 'POP')
    expect(landing).toBe('/')

    await show('/', 'POP', '/gb/cambridgeshire')
    expect(landing).toBeNull()
    await show('/gb', 'REPLACE', '/gb/cambridgeshire')
    expect(landing).toBeNull()
  })

  it('stays put once the visitor moves on, and through any replace after that', async () => {
    await boot('/gb/cambridgeshire', '/gb/cambridgeshire')
    await go('/gb/cambridgeshire/cambridge')
    await go('/gb/cambridgeshire/ely', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })
})
