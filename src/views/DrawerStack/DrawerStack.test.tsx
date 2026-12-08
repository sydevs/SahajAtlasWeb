// @vitest-environment jsdom
//
// A DOM because what the stack owns is wiring a pure spec cannot reach: carrying out the step
// `backStep` names, and handing it caches the stack reads but never observes. Inline, so no vaul
// sheet is involved; the sheet's own logic has its specs beside it. A probe stands in for the
// routed view through the stack's `view` prop and reads the control it is given.
//
// Deliberately no @testing-library/react. React exports `act`, and `createRoot` is enough.
import type { ReactNode } from 'react'
import type { DrawerControl } from '@/views/shared'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import {
  type Location,
  MemoryRouter,
  type NavigateFunction,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DrawerStack } from './DrawerStack'

import { regionsQuery } from '@/config/api'
import { useBrowsedCountry } from '@/config/store'
import { LandingViewContext } from '@/hooks/use-landing-view'
import { mockRegionNodes } from '@/mocks/regions'
import { useDrawerControl } from '@/views/shared'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const LONDON = '/gb/greater-london/london'

let control: DrawerControl
let seen: { location: Location; type: string }
let navigate: NavigateFunction

function ViewProbe() {
  control = useDrawerControl()

  return null
}

function RouterProbe() {
  seen = { location: useLocation(), type: useNavigationType() }
  navigate = useNavigate()

  return null
}

let client: QueryClient
let root: ReturnType<typeof createRoot>

type Entry = string | { pathname: string; search?: string; state?: unknown }

/** The stack at `path`, over `entries`, on a widget the host opened on `landing`. */
const mount = (path: string, entries: Entry[], landing: string | null = null) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
          <LandingViewContext.Provider value={landing}>
            <DrawerStack inline view={{ path, node: <ViewProbe /> }} />
          </LandingViewContext.Provider>
          <RouterProbe />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )

const dismiss = () => act(async () => control.dismiss())

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  // A view the stack routes to after a dismiss reads SahajCloud: it waits, and reaches nothing.
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  useBrowsedCountry.setState({ code: undefined })
  client = new QueryClient()
  root = createRoot(document.createElement('div'))
})

afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

describe('Back', () => {
  it('steps back through in-widget history, to the entry it names', async () => {
    await mount(LONDON, ['/gb', { pathname: LONDON, state: { depth: 1, from: '/gb' } }])

    expect(control.backTo).toBe('/gb')

    await dismiss()

    expect(seen.type).toBe('POP')
    expect(seen.location.pathname).toBe('/gb')
  })

  it('climbs from a fresh deep link, saying where it climbed from', async () => {
    await mount(LONDON, [LONDON])

    expect(control.backTo).toBe('/gb/greater-london')

    await dismiss()

    expect(seen.type).toBe('PUSH')
    expect(seen.location.pathname).toBe('/gb/greater-london')
    expect(seen.location.state).toEqual({ climbedFrom: LONDON })
  })

  it('climbs the region tree once it arrives, rather than the words typed', async () => {
    const typed = '/united-kingdom/greater-london/london'

    await mount(typed, [typed])
    expect(control.backTo).toBe('/united-kingdom/greater-london')

    await act(async () => {
      client.setQueryData(['regions'], mockRegionNodes)
    })
    expect(control.backTo).toBe('/gb/greater-london')

    await dismiss()
    expect(seen.location.pathname).toBe('/gb/greater-london')
  })

  it('closes answered filters onto their results, in place of their own entry', async () => {
    const state = { host: 'kept' }

    await mount(`${LONDON}/filters`, [
      { pathname: `${LONDON}/filters`, search: '?langs=fr', state },
    ])

    await dismiss()

    expect(seen.type).toBe('REPLACE')
    expect(seen.location.pathname).toBe('/search')
    expect(new URLSearchParams(seen.location.search).get('langs')).toBe('fr')
    expect(new URLSearchParams(seen.location.search).get('region')).toBe('london')
    expect(seen.location.state).toEqual(state)
  })

  it('has nowhere to go from the root, and leaves it there', async () => {
    await mount('/', ['/'])

    expect(control.backTo).toBeUndefined()

    await dismiss()

    expect(seen.location.pathname).toBe('/')
  })

  it('has nowhere to go from the view the host opened the widget on, and leaves it there', async () => {
    await mount(LONDON, [LONDON], LONDON)

    expect(control.backTo).toBeUndefined()

    await dismiss()

    expect(seen.location.pathname).toBe(LONDON)
  })

  it('still steps back from that view to wherever the visitor was', async () => {
    await mount(LONDON, ['/gb', { pathname: LONDON, state: { depth: 1, from: '/gb' } }], LONDON)

    expect(control.backTo).toBe('/gb')
  })
})

describe('the browsed country', () => {
  it('follows the page, holds through routes naming none, and clears on the world', async () => {
    await mount(LONDON, [LONDON])
    // The code is the country node's, so it waits for the tree.
    expect(useBrowsedCountry.getState().code).toBeUndefined()

    await act(async () => {
      client.setQueryData(['regions'], mockRegionNodes)
    })
    expect(useBrowsedCountry.getState().code).toBe('GB')

    await act(async () => navigate('/search'))
    expect(useBrowsedCountry.getState().code).toBe('GB')

    await act(async () => navigate('/'))
    expect(useBrowsedCountry.getState().code).toBeUndefined()
  })

  it("reads the country's own code, never its slug", async () => {
    client.setQueryData(
      ['regions'],
      mockRegionNodes.map((node) => (node.slug === 'de' ? { ...node, slug: 'deutschland' } : node)),
    )
    await mount('/deutschland', ['/deutschland'])

    expect(useBrowsedCountry.getState().code).toBe('DE')
  })
})

describe('the caches the climb reads', () => {
  // A view that reads the tree builds its query while it renders, and the cache tells every
  // subscriber at once. A stack that moved on that, with no data yet, updated itself inside the
  // view's render, which React refuses with a console error on every page.
  function BuildsTree() {
    useQuery({ ...regionsQuery(), enabled: false })

    return null
  }

  it('re-reads when data arrives, never when a view builds the query', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    const render = (node: ReactNode) =>
      act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[LONDON]}>
              <DrawerStack inline view={{ path: LONDON, node }} />
            </MemoryRouter>
          </QueryClientProvider>,
        ),
      )

    // Mounted first, so the stack is already listening when the view builds the query.
    await render(<ViewProbe />)
    await render(<BuildsTree />)

    expect(error.mock.calls.map(([message]) => String(message))).not.toContainEqual(
      expect.stringContaining('while rendering a different component'),
    )
    error.mockRestore()
  })

  // The feed arrives, and before the stack has re-rendered for it, a view's render observes the
  // tree: that event moves no data, so it must not hand the stack its pending update mid-render.
  it('holds a pending re-read through a view observing the tree', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const node = (view: ReactNode) => (
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[LONDON]}>
          <DrawerStack inline view={{ path: LONDON, node: view }} />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await act(async () => root.render(node(<ViewProbe />)))
    await act(async () => {
      client.setQueryData(['geojson'], { type: 'FeatureCollection', features: [] })
      root.render(node(<BuildsTree />))
    })

    expect(error.mock.calls.map(([message]) => String(message))).not.toContainEqual(
      expect.stringContaining('while rendering a different component'),
    )
    error.mockRestore()
  })
})
