// @vitest-environment jsdom
//
// A DOM because the tracker is an agreement with react-router's own navigation type: a replace
// settles the landing view, a push ends it, and only a real Router reports which one ran.
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router'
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

/** The widget opening on `path`, on a page whose bare address shows the landing route `route`. */
const boot = (path: string, route?: string, strict = false) => {
  const tracker = (
    <LandingRouteContext.Provider value={{ route, adopt: () => {} }}>
      <MemoryRouter initialEntries={[path]}>
        <Tracker />
      </MemoryRouter>
    </LandingRouteContext.Provider>
  )

  return act(async () => root.render(strict ? <StrictMode>{tracker}</StrictMode> : tracker))
}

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

  it('stays put once the visitor moves on, and through any replace after that', async () => {
    await boot('/gb/cambridgeshire', '/gb/cambridgeshire')
    await go('/gb/cambridgeshire/cambridge')
    await go('/gb/cambridgeshire/ely', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })
})
