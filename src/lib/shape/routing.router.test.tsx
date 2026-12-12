// @vitest-environment jsdom

/**
 * The one jsdom spec Stage R earns, and it replaces `hash.router.test.tsx` — whose lesson is the
 * reason it exists.
 *
 * That file was written because `hash.test.ts` covered `mountRoute` exhaustively, in the node lane,
 * and still missed the thing that mattered: react-router writes `#/!/gb/london`, not `#!/gb/london`,
 * because it normalises the basename. A pure spec can only pin what OUR function decides, never
 * whether the library it feeds agrees.
 *
 * **A custom `History` is a far larger foreign contract than a basename was.** `Router` reads
 * `location`, calls `navigator.createHref` for every `<Link>`, and defaults `location.key` to a
 * constant if we do not mint one. Each of those is an agreement we can only assert by driving the
 * real router.
 */
import { act, useEffect, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Link, useLocation, useSearchParams } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryHistory, pathShape } from '@/lib/atlas-history'
import { useHrefFor, useHomeRoute } from '@/config/routing'
import { routeFromParam } from '@/lib/shape/routing'
import AtlasRouter from '@/router'

/** jsdom's own origin — the assertions below are about SHAPE, not about a particular host. */
const ORIGIN = window.location.origin
const HOST = `${ORIGIN}/classes?p=123`

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

/** Put jsdom on a host-shaped URL with a foreign parameter already present. */
function visit(href: string) {
  window.history.replaceState(null, '', href.replace(ORIGIN, ''))
}

/** The route the address bar now carries, read back the way the widget writes it. */
function routeInUrl() {
  return routeFromParam(window.location.search)
}

beforeEach(() => {
  // React requires this to be set for `act` to be recognised outside a test renderer.
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  visit(HOST)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

// `settled={false}`, as a query embed naming no `home` passes: the region arrives with the
// client record, so until `adoptHome` has it no spelling is folded.
const render = (ui: React.ReactNode, path = '/') =>
  act(() => {
    root.render(
      <AtlasRouter mode="query" path={path} settled={false}>
        {ui}
      </AtlasRouter>,
    )
  })

const renderPath = (ui: React.ReactNode, path: string, prefix: string) =>
  act(() => {
    root.render(
      <AtlasRouter mode="path" path={path} prefix={prefix}>
        {ui}
      </AtlasRouter>,
    )
  })

function Probe() {
  const location = useLocation()

  return (
    <>
      <span data-testid="path">{location.pathname + location.search}</span>
      <span data-testid="key">{location.key}</span>
      <span data-testid="depth">{String((location.state as { d?: number } | null)?.d ?? '-')}</span>
      <Link data-testid="link" to="/nl/amsterdam">
        go
      </Link>
    </>
  )
}

const read = (id: string) => container.querySelector(`[data-testid="${id}"]`)?.textContent
const link = () => container.querySelector('a') as HTMLAnchorElement

describe('the query router, against the real react-router', () => {
  it('boots at the route in the page URL, not the fallback', () => {
    visit(`${ORIGIN}/classes?p=123&atlas=/gb/london`)
    render(<Probe />, '/fallback')

    expect(read('path')).toBe('/gb/london')
  })

  it('boots at the fallback when the page names no route, and writes nothing', () => {
    const before = window.location.href

    render(<Probe />, '/gb/london')

    expect(read('path')).toBe('/gb/london')
    // Boot writes nothing: a query parameter is a cache key and a second URL for one page.
    expect(window.location.href).toBe(before)
  })

  /**
   * The middle-click fix (#92, #142). This is the assertion those tickets could not make: an
   * in-widget href is now a real, absolute URL on the host's origin, so "copy link address" and
   * open-in-new-tab give somebody a link that works.
   */
  it('renders an absolute host-origin href, preserving the host’s own parameter', () => {
    render(<Probe />)

    expect(link().getAttribute('href')).toBe(`${ORIGIN}/classes?p=123&atlas=/nl/amsterdam`)
  })

  it('pushes on click, keeping the host’s pathname and parameters', () => {
    render(<Probe />)
    act(() => link().click())

    expect(read('path')).toBe('/nl/amsterdam')
    expect(window.location.pathname).toBe('/classes')
    expect(new URLSearchParams(window.location.search).get('p')).toBe('123')
    expect(new URLSearchParams(window.location.search).get('atlas')).toBe('/nl/amsterdam')
  })

  /**
   * ⚠ `Router` defaults `location.key` to the literal `"default"`. A history that does not mint
   * one collapses every `rememberCamera(location.key)` snapshot into a single bucket for the whole
   * session — back-navigation restores the wrong viewport, and nothing else in the app reads
   * `key`, so every other test stays green.
   */
  it('mints a distinct key per entry', () => {
    render(<Probe />)
    const first = read('key')

    act(() => link().click())

    expect(first).not.toBe('default')
    expect(read('key')).not.toBe(first)
  })

  it('round-trips the widget’s own query state without leaking it to the host', () => {
    function Filters() {
      const [params, setParams] = useSearchParams()

      useEffect(() => {
        if (!params.get('sort')) setParams({ sort: 'soonest' }, { replace: true })
      }, [params, setParams])

      return <span data-testid="sort">{params.get('sort') ?? '-'}</span>
    }

    render(<Filters />, '/search')

    expect(read('sort')).toBe('soonest')
    // The widget's own parameter lives INSIDE our value, never beside the host's.
    expect(new URLSearchParams(window.location.search).get('sort')).toBeNull()
    expect(new URLSearchParams(window.location.search).get('atlas')).toContain('sort')
  })

  it('preserves state across a push, so the drawer stack’s depth stamp survives', () => {
    function Stamped() {
      const location = useLocation()

      return (
        <>
          <span data-testid="depth">
            {String((location.state as { d?: number } | null)?.d ?? '-')}
          </span>
          <Link state={{ d: 2 }} to="/nl">
            go
          </Link>
        </>
      )
    }

    render(<Stamped />)
    act(() => link().click())

    expect(read('depth')).toBe('2')
  })

  it('leaves the host’s own history.state untouched', () => {
    window.history.replaceState({ hostOwned: 'keep me' }, '', window.location.href)
    render(<Probe />)
    act(() => link().click())

    expect((window.history.state as { hostOwned?: string }).hostOwned).toBe('keep me')
  })

  it('renders the fallback rather than nothing for a refused route', () => {
    // #92's blank widget, in its new form: a hostile value must not reach the router.
    visit(`${ORIGIN}/classes?atlas=//evil.example`)
    render(<Probe />, '/gb')

    expect(read('path')).toBe('/gb')
  })

  it('offers no resolver in memory mode, which is what "no link" means', () => {
    act(() => {
      root.render(
        <AtlasRouter mode="memory" path="/gb">
          <Probe />
        </AtlasRouter>,
      )
    })

    expect(read('path')).toBe('/gb')
    // Memory mode still renders. It simply never writes the URL.
    expect(window.location.search).toBe('?p=123')
  })
})

/**
 * Path mode against the real router.
 *
 * Same justification as the query suite above, and one addition specific to this mode: react-router
 * has its own `basename` feature that does what this looks like, and we deliberately do not use it,
 * because `Router` renders `null` on a basename miss, silently, which is #92's blank widget. Our
 * guard lives in `mountDecision`, and is asserted in the node lane. What can only be asserted here
 * is that the library agrees with the URLs our history composes.
 */
describe('the path router, against the real react-router', () => {
  it('boots at the pathname under the prefix', () => {
    visit(`${ORIGIN}/map/gb/london`)
    // ⚠ A fallback DIFFERENT from the expectation, so this cannot pass on `read() ?? initialPath`
    // with the path shape returning nothing — which is how three of these specs were vacuous.
    renderPath(<Probe />, '/fallback', '/map')

    expect(read('path')).toBe('/gb/london')
  })

  it('renders an absolute href under the prefix, not against the widget’s own route', () => {
    visit(`${ORIGIN}/map/gb/london`)
    renderPath(<Probe />, '/gb/london', '/map')

    // The whole point of `createHref` being absolute: middle-click, "copy link address" and
    // open-in-new-tab all read this string.
    expect(link().href).toBe(`${ORIGIN}/map/nl/amsterdam`)
  })

  it('pushes into the host’s pathname, keeping their foreign parameters', () => {
    visit(`${ORIGIN}/map/gb?p=123`)
    renderPath(<Probe />, '/gb', '/map')

    act(() => link().click())

    expect(window.location.pathname).toBe('/map/nl/amsterdam')
    expect(new URLSearchParams(window.location.search).get('p')).toBe('123')
    expect(read('path')).toBe('/nl/amsterdam')
  })

  it('mints a distinct key per entry here too — camera history depends on it', () => {
    visit(`${ORIGIN}/map/gb`)
    renderPath(<Probe />, '/gb', '/map')

    const first = read('key')

    act(() => link().click())

    expect(read('key')).not.toBe(first)
    expect(read('key')).not.toBe('default')
  })

  it('round-trips the route’s query through ?atlas=, leaving the host’s parameters alone', () => {
    visit(`${ORIGIN}/map/search?utm_source=news&atlas=sort%3Ddistance%26format%3Donline`)
    renderPath(<Probe />, '/fallback', '/map')

    expect(read('path')).toBe('/search?sort=distance&format=online')

    // Navigating is what proves the host's parameter survives — asserting it without one only
    // re-reads the URL the test itself wrote.
    act(() => link().click())

    expect(new URLSearchParams(window.location.search).get('utm_source')).toBe('news')
    expect(window.location.pathname).toBe('/map/nl/amsterdam')
  })

  it('roots at the prefix itself for the root route', () => {
    visit(`${ORIGIN}/map`)
    renderPath(<Probe />, '/fallback', '/map')

    expect(read('path')).toBe('/')
  })
})

/**
 * An old `#!/…` link, adopted at boot. `mountDecision` picks the route (node lane); what only a
 * real router can say is that the URL it then reads holds that route, and no `#!` any more.
 */
describe('an old #! link', () => {
  it('moves into ?atlas= under query routing, keeping the host’s parameter', () => {
    visit(`${ORIGIN}/classes?p=123#!/gb/london`)
    render(<Probe />, '/gb/london')

    expect(routeInUrl()).toBe('/gb/london')
    expect(new URLSearchParams(window.location.search).get('p')).toBe('123')
    expect(window.location.hash).toBe('')
  })

  it('moves into the pathname under path routing, its query into ?atlas=', () => {
    visit(`${ORIGIN}/map#/!/search?q=London&center=-0.12,51.5`)
    // ⚠ The pathname names the root here, so only the rewrite can make the path shape read this.
    renderPath(<Probe />, '/search?q=London&center=-0.12,51.5', '/map')

    expect(window.location.pathname).toBe('/map/search')
    expect(window.location.hash).toBe('')
    expect(read('path')).toBe('/search?q=London&center=-0.12,51.5')
  })

  it('leaves a host’s own anchor alone', () => {
    visit(`${ORIGIN}/classes#respond`)
    render(<Probe />, '/gb')

    expect(window.location.hash).toBe('#respond')
    expect(routeInUrl()).toBeUndefined()
  })
})

/** jsdom traverses history in a task of its own, as a browser does. */
const popped = () =>
  new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }))

describe("the history's own mechanics, on jsdom's session history", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The legacy `?view=week` is a redirect, not a second way to name the view (#576): the
  // rewrite sits on the one funnel every route enters by, so the boot read, a push and a pop
  // all land on `/calendar/week` and no reader ever sees the parameter.
  it('rewrites the legacy calendar parameter on the boot read and on a push', () => {
    visit(`${ORIGIN}/classes?atlas=/calendar%3Fview=week%26region=gb`)

    const history = createQueryHistory({ initialPath: '/fallback' })

    expect(history.location.pathname).toBe('/calendar/week')
    expect(history.location.search).toBe('?region=gb')

    history.push('/calendar?view=week')

    expect(history.location.pathname).toBe('/calendar/week')
    // The URL this wrote and the tree it told must carry the same route: built from the raw one,
    // the address bar would keep `?view=week` under a widget already showing `/calendar/week`.
    expect(routeInUrl()).toBe('/calendar/week')
  })

  it('never writes an identical URL on a replace, and still tells the tree', () => {
    visit(`${ORIGIN}/classes?atlas=/gb`)

    const history = createQueryHistory({ initialPath: '/fallback' })
    const replaceState = vi.spyOn(window.history, 'replaceState')
    const listener = vi.fn()

    history.listen(listener)
    history.replace('/gb')

    expect(replaceState).not.toHaveBeenCalled()
    expect(listener).toHaveBeenCalledOnce()
  })

  it('keeps the tree in step with the route when the document refuses the write', () => {
    const history = createQueryHistory({ initialPath: '/fallback' })
    const listener = vi.fn()

    vi.spyOn(window.history, 'pushState').mockImplementation(() => {
      throw new DOMException('refused', 'SecurityError')
    })
    history.listen(listener)

    expect(() => history.push('/gb')).not.toThrow()
    expect(history.location.pathname).toBe('/gb')
    expect(listener).toHaveBeenCalledOnce()
  })

  it('pops back to the stored entry, then to the boot route on one that predates the widget', async () => {
    const history = createQueryHistory({ initialPath: '/fallback' })
    const unlisten = history.listen(() => {})

    history.push('/gb')

    const gbKey = history.location.key

    history.push('/gb/london')
    history.go(-1)
    await popped()

    expect(history.action).toBe('POP')
    expect(history.location).toMatchObject({ pathname: '/gb', key: gbKey })

    history.go(-1)
    await popped()

    expect(history.location.pathname).toBe('/fallback')
    unlisten()
  })

  // The widget writes the world list as the bare page when there is no home view, so a bare
  // entry it wrote is the root. Only an entry the host made, or one that predates the widget,
  // falls back to the route the widget booted at.
  it('reads a bare entry the widget wrote as the world list, where there is no home view', async () => {
    visit(`${ORIGIN}/classes?atlas=/gb/london`)

    const history = createQueryHistory({ initialPath: '/gb/london' })
    const unlisten = history.listen(() => {})

    history.push('/')
    expect(window.location.search).toBe('')

    history.go(-1)
    await popped()
    expect(history.location.pathname).toBe('/gb/london')

    history.go(1)
    await popped()
    expect(history.location.pathname).toBe('/')
    unlisten()
  })

  it('stops listening on unsubscribe', () => {
    const history = createQueryHistory({ initialPath: '/fallback' })
    const listener = vi.fn()

    history.listen(listener)()
    history.push('/gb')

    expect(listener).not.toHaveBeenCalled()
  })
})

/**
 * The home view (H), against jsdom's session history: the bare page shows it, and no write
 * opens it (sydevs/SahajCloud#1384). Hosts with a home region used to see their address rewritten
 * to `/nl` on load.
 */
describe('the home view, on the page’s own address', () => {
  it('opens the bare page on H without writing the address or adding an entry', () => {
    visit(`${ORIGIN}/locatelessons?p=7`)

    const length = window.history.length
    const replaceState = vi.spyOn(window.history, 'replaceState')
    const history = createQueryHistory({ initialPath: '/nl', home: '/nl' })

    expect(history.location.pathname).toBe('/nl')
    expect(replaceState).not.toHaveBeenCalled()
    expect(window.location.href).toBe(`${ORIGIN}/locatelessons?p=7`)
    expect(window.history.length).toBe(length)
    replaceState.mockRestore()
  })

  it('writes the bare page for H, and /world for the world list', () => {
    visit(`${ORIGIN}/locatelessons`)

    const history = createQueryHistory({ initialPath: '/nl', home: '/nl' })

    history.push('/nl/amsterdam')
    expect(routeInUrl()).toBe('/nl/amsterdam')

    history.push('/nl')
    expect(window.location.search).toBe('')

    history.push('/')
    expect(routeInUrl()).toBe('/world')
    expect(history.location.pathname).toBe('/')
  })

  it('reads /world as the world list, and folds a spelled-out H to the bare page', () => {
    visit(`${ORIGIN}/locatelessons?atlas=/world`)
    expect(createQueryHistory({ initialPath: '/nl', home: '/nl' }).location.pathname).toBe('/')
    expect(routeInUrl()).toBe('/world')

    visit(`${ORIGIN}/locatelessons?p=7&atlas=/nl`)

    const length = window.history.length
    const history = createQueryHistory({ initialPath: '/nl', home: '/nl' })

    expect(history.location.pathname).toBe('/nl')
    expect(window.location.search).toBe('?p=7')
    expect(window.history.length).toBe(length)
  })

  it('reads /world as the root, and writes the bare page back, where there is no H', () => {
    visit(`${ORIGIN}/locatelessons?atlas=/world`)

    const history = createQueryHistory({ initialPath: '/' })

    expect(history.location.pathname).toBe('/')
    expect(window.location.search).toBe('')
  })

  it('holds /world until the record answers, then keeps it with a region and folds it without', () => {
    visit(`${ORIGIN}/locatelessons?atlas=/world`)

    const withRegion = createQueryHistory({ initialPath: '/', settled: false })

    expect(routeInUrl()).toBe('/world')
    withRegion.adoptHome('/nl')
    expect(withRegion.location.pathname).toBe('/')
    expect(routeInUrl()).toBe('/world')

    createQueryHistory({ initialPath: '/', settled: false }).adoptHome(undefined)
    expect(window.location.search).toBe('')
  })

  it('adopts a region that arrives after boot as a replace, with no write', () => {
    visit(`${ORIGIN}/locatelessons`)

    const history = createQueryHistory({ initialPath: '/', settled: false })
    const listener = vi.fn()
    const replaceState = vi.spyOn(window.history, 'replaceState')

    history.listen(listener)
    expect(history.location.pathname).toBe('/')

    history.adoptHome('/nl')

    expect(history.location.pathname).toBe('/nl')
    expect(history.action).toBe('REPLACE')
    expect(listener).toHaveBeenCalledOnce()
    expect(replaceState).not.toHaveBeenCalled()
    expect(window.location.href).toBe(`${ORIGIN}/locatelessons`)
    replaceState.mockRestore()
  })

  it('leaves a visitor who has already moved where they are when the region arrives', () => {
    visit(`${ORIGIN}/locatelessons`)

    const history = createQueryHistory({ initialPath: '/' })

    history.push('/gb')
    history.adoptHome('/nl')

    expect(history.location.pathname).toBe('/gb')
    expect(history.createURL('/nl').href).toBe(`${ORIGIN}/locatelessons`)
  })

  it('shows a home region that a child adopts in its first layout effect, before the router listens', () => {
    visit(`${ORIGIN}/locatelessons?p=7`)

    function Adopter() {
      const { adopt } = useHomeRoute()

      useLayoutEffect(() => adopt('/nl'), [adopt])

      return null
    }

    render(
      <>
        <Adopter />
        <Probe />
      </>,
      '/',
    )

    expect(read('path')).toBe('/nl')
    expect(window.location.search).toBe('?p=7')
  })

  it('renders a home view adopted before the router listens, though the visitor stays put', () => {
    visit(`${ORIGIN}/locatelessons?atlas=/gb/london`)

    function Adopter() {
      const { adopt } = useHomeRoute()

      useLayoutEffect(() => adopt('/nl'), [adopt])

      return null
    }

    function Links() {
      const { route } = useHomeRoute()
      const hrefFor = useHrefFor()

      return <span data-testid="links">{`${route} ${hrefFor?.('/')}`}</span>
    }

    render(
      <>
        <Adopter />
        <Links />
        <Probe />
      </>,
      '/',
    )

    expect(read('path')).toBe('/gb/london')
    expect(read('links')).toBe(`/nl ${ORIGIN}/locatelessons?atlas=/world`)
  })

  it('does the same in path mode: the address stays bare, /world opens the list, {prefix}/nl folds', () => {
    visit(`${ORIGIN}/locatelessons`)

    const history = createQueryHistory({
      initialPath: '/nl',
      home: '/nl',
      shape: pathShape('/locatelessons'),
    })

    expect(history.location.pathname).toBe('/nl')
    expect(window.location.pathname).toBe('/locatelessons')

    history.push('/')
    expect(window.location.pathname).toBe('/locatelessons/world')

    visit(`${ORIGIN}/locatelessons/world`)
    expect(
      createQueryHistory({
        initialPath: '/nl',
        home: '/nl',
        shape: pathShape('/locatelessons'),
      }).location.pathname,
    ).toBe('/')

    visit(`${ORIGIN}/locatelessons/nl`)
    createQueryHistory({ initialPath: '/nl', home: '/nl', shape: pathShape('/locatelessons') })
    expect(window.location.pathname).toBe('/locatelessons')
  })
})
