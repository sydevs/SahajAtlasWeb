// @vitest-environment jsdom
//
// A DOM because the tracker is an agreement with react-router's own navigation type: a replace
// settles the landing view, a push ends it, and only a real Router reports which one ran.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useLandingView, useTrackLandingView } from './use-landing-view'

import embed from '@/config/embed'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let navigate: ReturnType<typeof useNavigate>

function Tracker() {
  navigate = useNavigate()
  useTrackLandingView()

  return null
}

const boot = (path: string, routeFromPage: boolean) => {
  embed.config = { ...embed.config, routeFromPage }

  return act(async () =>
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Tracker />
      </MemoryRouter>,
    ),
  )
}

const go = (to: string, replace = false) => act(async () => void navigate(to, { replace }))

beforeEach(() => {
  useLandingView.setState({ path: null })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  embed.config = { ...embed.config, routeFromPage: false }
})

describe('the landing view', () => {
  it('is the route the host opened the widget on', async () => {
    await boot('/gb/cambridgeshire', false)

    expect(useLandingView.getState().path).toBe('/gb/cambridgeshire')
  })

  it("is nothing where a visitor's own link opened it", async () => {
    await boot('/gb/cambridgeshire', true)

    expect(useLandingView.getState().path).toBeNull()
    await go('/gb', true)
    expect(useLandingView.getState().path).toBeNull()
  })

  it('follows the replaces that settle it, such as the home redirect', async () => {
    await boot('/', false)
    await go('/gb/cambridgeshire', true)

    expect(useLandingView.getState().path).toBe('/gb/cambridgeshire')
  })

  it('stays put once the visitor moves on, and through any replace after that', async () => {
    await boot('/gb/cambridgeshire', false)
    await go('/gb/cambridgeshire/cambridge')
    await go('/gb/cambridgeshire/ely', true)

    expect(useLandingView.getState().path).toBe('/gb/cambridgeshire')
  })
})
