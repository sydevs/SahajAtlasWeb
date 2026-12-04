// @vitest-environment jsdom
//
// A DOM because the tracker is an agreement with react-router's own navigation type: a replace
// settles the landing view, a push ends it, and only a real Router reports which one ran.
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useTrackLandingView } from './use-landing-view'

import embed, { DEFAULT_EMBED_CONFIG } from '@/config/embed'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot>
let navigate: ReturnType<typeof useNavigate>
let landing: string | null | undefined

function Tracker() {
  navigate = useNavigate()
  landing = useTrackLandingView()

  return null
}

/** The widget opening on `path`, under the loader configuration the embed booted with. */
const boot = (path: string, config: Partial<typeof DEFAULT_EMBED_CONFIG> = {}, strict = false) => {
  embed.config = { ...DEFAULT_EMBED_CONFIG, ...config }

  const tracker = (
    <MemoryRouter initialEntries={[path]}>
      <Tracker />
    </MemoryRouter>
  )

  return act(async () => root.render(strict ? <StrictMode>{tracker}</StrictMode> : tracker))
}

const go = (to: string, replace = false) => act(async () => void navigate(to, { replace }))

beforeEach(() => {
  landing = undefined
  root = createRoot(document.createElement('div'))
})

afterEach(() => {
  embed.config = DEFAULT_EMBED_CONFIG

  return act(() => root.unmount())
})

describe('the landing view', () => {
  it('is the route the host opened the widget on', async () => {
    await boot('/gb/cambridgeshire', { route: '/gb/cambridgeshire?days=2' })

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('matches that route however the address encodes it', async () => {
    await boot('/be/li%C3%A8ge', { route: '/be/liège' })

    expect(landing).toBe('/be/li%C3%A8ge')
  })

  it.each([
    ['a visitor’s link elsewhere', { route: '/gb' }],
    ['an address with no host route at all, standalone or in path mode', {}],
    [
      'a route the page handed the loader, which is a visitor’s link',
      { route: '/gb/cambridgeshire', routeFromPage: true },
    ],
  ])('is nothing where %s opened it', async (_, config) => {
    await boot('/gb/cambridgeshire', config)

    expect(landing).toBeNull()
    await go('/gb', true)
    expect(landing).toBeNull()
  })

  it('follows the replaces that settle it, such as the home redirect', async () => {
    await boot('/')
    await go('/gb/cambridgeshire', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('follows them under StrictMode too, whose replayed mount reads as a POP', async () => {
    await boot('/', {}, true)
    await go('/gb/cambridgeshire', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('stays put once the visitor moves on, and through any replace after that', async () => {
    await boot('/gb/cambridgeshire', { route: '/gb/cambridgeshire' })
    await go('/gb/cambridgeshire/cambridge')
    await go('/gb/cambridgeshire/ely', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })
})
