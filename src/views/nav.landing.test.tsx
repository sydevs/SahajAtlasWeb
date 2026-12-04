// @vitest-environment jsdom
//
// A DOM because Back reads the router's location against the landing view's store, and only a
// render shows whether the button is there.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BackButton } from './nav'

import { useLandingView } from '@/hooks/use-landing-view'
import { DrawerControlContext, NO_DRAWER_CONTROL } from '@/views/shared'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ t: (key: string) => key, countryName: () => undefined }),
}))

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

const render = (path: string) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <DrawerControlContext.Provider value={{ ...NO_DRAWER_CONTROL, backTo: '/gb' }}>
            <BackButton />
          </DrawerControlContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useLandingView.setState({ path: null })
})

describe('Back', () => {
  it('is left out on the view the host opened the widget on', async () => {
    useLandingView.setState({ path: '/gb/cambridgeshire' })
    await render('/gb/cambridgeshire')

    expect(container.querySelector('button')).toBeNull()
  })

  it('shows on every other view', async () => {
    useLandingView.setState({ path: '/gb/cambridgeshire' })
    await render('/gb/cambridgeshire/cambridge')

    expect(container.querySelector('button')).not.toBeNull()
  })

  it("shows on a view a visitor's own link opened", async () => {
    useLandingView.setState({ path: null })
    await render('/gb/cambridgeshire')

    expect(container.querySelector('button')).not.toBeNull()
  })
})
