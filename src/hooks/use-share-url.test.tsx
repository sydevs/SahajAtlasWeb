import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { useShareUrl } from './use-share-url'

import embed from '@/config/embed'
import { DEFAULT_WIDGET_MODE, WidgetModeContext, type WidgetMode } from '@/config/mode'
import { RoutingContext, type HrefFor } from '@/config/routing'

// `shareableUrl`, in `lib/url.test.ts`, pins the decision itself, exhaustively.
// So what is left to cover here is only what a pure test cannot see: whether the route resolver
// reaches the hook through context, whether its absence is what "no link" means, and which
// runtimes count as a host's own page.
const CANONICAL = 'https://wemeditate.example/uk/cambridge/monday'
const EVENT_ROUTE = '/united-kingdom/cambridge/101'

/** This is a resolver shaped like the real one: the host's page, with our route as a parameter. */
const resolver: HrefFor = (route) => `https://host.example/classes?atlas=${route}`

function Probe({ canonical }: { canonical: string | null }) {
  return <>{useShareUrl(canonical, EVENT_ROUTE) ?? 'no-link'}</>
}

const render = (canonical: string | null, hrefFor?: HrefFor, mode: Partial<WidgetMode> = {}) =>
  renderToStaticMarkup(
    <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, ...mode }}>
      <RoutingContext.Provider value={hrefFor}>
        <Probe canonical={canonical} />
      </RoutingContext.Provider>
    </WidgetModeContext.Provider>,
  )

describe('useShareUrl', () => {
  afterEach(() => {
    embed.observed = null
  })

  it("resolves the EVENT's route, not whatever screen the sharer is on", () => {
    // Issue #115 recorded this fix, and could not make it while the route was a fragment.
    // Handing over `window.location.href` handed over the share drawer itself.
    expect(render(null, resolver)).toBe(`https://host.example/classes?atlas=${EVENT_ROUTE}`)
  })

  it("prefers the host's own page over the canonical when embedded", () => {
    expect(render(CANONICAL, resolver)).toBe(resolver(EVENT_ROUTE))
  })

  it('prefers the canonical over its own URL on the standalone page', () => {
    expect(render(CANONICAL, resolver, { standalone: true })).toBe(CANONICAL)
  })

  it("prefers the canonical where the host's page is itself framed", () => {
    // A Wix HTML embed: the resolver answers the platform frame's address, not the host's page.
    embed.observed = { topLevel: false } as unknown as typeof embed.observed
    expect(render(CANONICAL, resolver)).toBe(CANONICAL)
  })

  it('offers nothing when there is no resolver — memory mode', () => {
    // No provider value means the widget's route is not in a URL at all.
    // Offering the host page's own address would name their article, and nothing about the meditation.
    expect(render(null, undefined)).toBe('no-link')
  })

  it('still offers the canonical with no resolver', () => {
    expect(render(CANONICAL, undefined)).toBe(CANONICAL)
  })

  it('needs no window at all', () => {
    // The lane renders in node, and the hook is read during render.
    // So an SSR-shaped environment must not throw its way out of a share screen.
    // Nothing here touches `window` any more. That is the point of taking the resolver from context.
    expect(() => render(null, resolver)).not.toThrow()
  })
})
