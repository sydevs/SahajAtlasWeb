// @vitest-environment jsdom
//
// A DOM because the tracker is an agreement with react-router's own navigation type: a replace
// settles the home view, a push ends it, and only a real Router reports which one ran.
import type { NavigationType, Navigator } from 'react-router'

import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Router, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useTrackLandingView } from './use-landing-view'

import { HomeRouteContext } from '@/config/routing'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot>
let navigate: ReturnType<typeof useNavigate>
let home: string | null | undefined

function Tracker() {
  navigate = useNavigate()
  home = useTrackLandingView()

  return null
}

/** The widget on `path`, on a page whose bare address shows the home view `route`. */
const tracker = (path: string, route?: string) => (
  <HomeRouteContext.Provider value={{ route, adopt: () => {} }}>
    <MemoryRouter initialEntries={[path]}>
      <Tracker />
    </MemoryRouter>
  </HomeRouteContext.Provider>
)

const boot = (path: string, route?: string, strict = false) =>
  act(async () =>
    root.render(strict ? <StrictMode>{tracker(path, route)}</StrictMode> : tracker(path, route)),
  )

/**
 * The router's own state, which moves the home view and the location in one render, as
 * `AtlasRouter` does. `MemoryRouter` queues a navigation apart from the context around it.
 */
const navigator = { createHref: String, go: () => {}, push: () => {}, replace: () => {} }

const show = (path: string, type: 'POP' | 'REPLACE', route?: string) =>
  act(async () =>
    root.render(
      <HomeRouteContext.Provider value={{ route, adopt: () => {} }}>
        <Router
          location={path}
          navigationType={type as NavigationType}
          navigator={navigator as unknown as Navigator}
        >
          <Tracker />
        </Router>
      </HomeRouteContext.Provider>,
    ),
  )

const go = (to: string, replace = false) => act(async () => void navigate(to, { replace }))

beforeEach(() => {
  home = undefined
  root = createRoot(document.createElement('div'))
})

afterEach(() => act(() => root.unmount()))

describe('the home view', () => {
  it('is the home view the bare page shows', async () => {
    await boot('/gb/cambridgeshire', '/gb/cambridgeshire?days=2')

    expect(home).toBe('/gb/cambridgeshire')
  })

  it('matches that route however the address encodes it', async () => {
    await boot('/be/li%C3%A8ge', '/be/liège')

    expect(home).toBe('/be/li%C3%A8ge')
  })

  it.each([
    ['a visitor’s link elsewhere', '/gb'],
    ['an address with no home view at all, standalone or a host with no region', undefined],
  ])('is nothing where %s opened it', async (_, route) => {
    await boot('/gb/cambridgeshire', route)

    expect(home).toBeNull()
    await go('/gb', true)
    expect(home).toBeNull()
  })

  it('follows the replaces that settle it, such as the region the record names', async () => {
    await boot('/')
    await go('/gb/cambridgeshire', true)

    expect(home).toBe('/gb/cambridgeshire')
  })

  it('follows them under StrictMode too, whose replayed mount reads as a POP', async () => {
    await boot('/', undefined, true)
    await go('/gb/cambridgeshire', true)

    expect(home).toBe('/gb/cambridgeshire')
  })

  it('is nothing for the world list beside a home view, which is a visitor’s own link', async () => {
    await boot('/', '/gb/cambridgeshire')

    expect(home).toBeNull()
    await go('/gb', true)
    expect(home).toBeNull()
  })

  it('follows the home region the record names, which moves the first route as it arrives', async () => {
    await show('/', 'POP')
    await show('/gb/cambridgeshire', 'REPLACE', '/gb/cambridgeshire')

    expect(home).toBe('/gb/cambridgeshire')
  })

  it('lets go of the world list once the record names a home region beside it', async () => {
    await show('/', 'POP')
    expect(home).toBe('/')

    await show('/', 'POP', '/gb/cambridgeshire')
    expect(home).toBeNull()
    await show('/gb', 'REPLACE', '/gb/cambridgeshire')
    expect(home).toBeNull()
  })

  it('stays put once the visitor moves on, and through any replace after that', async () => {
    await boot('/gb/cambridgeshire', '/gb/cambridgeshire')
    await go('/gb/cambridgeshire/cambridge')
    await go('/gb/cambridgeshire/ely', true)

    expect(home).toBe('/gb/cambridgeshire')
  })
})
