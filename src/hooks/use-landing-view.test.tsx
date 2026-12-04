// @vitest-environment jsdom
//
// A DOM because the tracker is an agreement with react-router's own navigation type: a replace
// settles the landing view, a push ends it, and only a real Router reports which one ran.
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useTrackLandingView } from './use-landing-view'

import embed from '@/config/embed'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot>
let navigate: ReturnType<typeof useNavigate>
let landing: string | null | undefined

function Tracker() {
  navigate = useNavigate()
  landing = useTrackLandingView()

  return null
}

const boot = (path: string, routeFromPage: boolean, strict = false) => {
  embed.config = { ...embed.config, routeFromPage }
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
  act(() => root.unmount())
  embed.config = { ...embed.config, routeFromPage: false }
})

describe('the landing view', () => {
  it('is the route the host opened the widget on', async () => {
    await boot('/gb/cambridgeshire', false)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it("is nothing where a visitor's own link opened it", async () => {
    await boot('/gb/cambridgeshire', true)

    expect(landing).toBeNull()
    await go('/gb', true)
    expect(landing).toBeNull()
  })

  it('follows the replaces that settle it, such as the home redirect', async () => {
    await boot('/', false)
    await go('/gb/cambridgeshire', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('follows them under StrictMode too, whose replayed mount reads as a POP', async () => {
    await boot('/', false, true)
    await go('/gb/cambridgeshire', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })

  it('stays put once the visitor moves on, and through any replace after that', async () => {
    await boot('/gb/cambridgeshire', false)
    await go('/gb/cambridgeshire/cambridge')
    await go('/gb/cambridgeshire/ely', true)

    expect(landing).toBe('/gb/cambridgeshire')
  })
})
