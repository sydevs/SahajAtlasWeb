import type { EmbedFingerprint } from '@/loader/detect'

import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { useShareUrl } from './use-share-url'

import embed from '@/config/embed'
import { RoutingContext, type HrefFor } from '@/config/routing'

// `shareableUrl`, in `lib/url.test.ts`, pins the decision itself, exhaustively.
// So what is left to cover here is only what a pure test cannot see: whether the route resolver
// reaches the hook through context, whether its absence is what "no link" means, and which
// runtimes count as a host's own page.
const CANONICAL = 'https://wemeditate.example/uk/cambridge/monday'
const EVENT_ROUTE = '/united-kingdom/cambridge/101'

/** This is a resolver shaped like the real one: the host's page, with our route as a parameter. */
const resolver: HrefFor = (route) => `https://host.example/classes?atlas=${route}`

/**
 * What a loader boot leaves behind on an ideal host page. `canonicalViable` is the field the hook
 * reads; the three signals are carried so each case names the page it describes.
 * `loader/detect.ts` owns how the four relate, and `detect.test.ts` pins it.
 */
const booted = (signals: Partial<EmbedFingerprint> = {}): EmbedFingerprint => ({
  topLevel: true,
  urlWritable: true,
  paramPersisted: true,
  mode: 'inline',
  routing: 'query',
  canonicalViable: true,
  ...signals,
})

function Probe({ canonical }: { canonical: string | null }) {
  return <>{useShareUrl(canonical, EVENT_ROUTE) ?? 'no-link'}</>
}

const render = (canonical: string | null, hrefFor?: HrefFor) =>
  renderToStaticMarkup(
    <RoutingContext.Provider value={hrefFor}>
      <Probe canonical={canonical} />
    </RoutingContext.Provider>,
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
    embed.observed = booted()
    expect(render(CANONICAL, resolver)).toBe(resolver(EVENT_ROUTE))
  })

  it('prefers the canonical where no loader booted — the standalone page, and Storybook', () => {
    expect(render(CANONICAL, resolver)).toBe(CANONICAL)
  })

  it("prefers the canonical where the host's page is itself framed", () => {
    // A Wix HTML embed: the resolver answers the platform frame's address, not the host's page.
    embed.observed = booted({ topLevel: false, mode: 'iframe', canonicalViable: false })
    expect(render(CANONICAL, resolver)).toBe(CANONICAL)
  })

  it("prefers the canonical where the host's router eats the route parameter", () => {
    // The resolver still answers, and the link it builds opens the atlas root on that host.
    // `topLevel` alone cannot see this, which is why the hook reads `canonicalViable`.
    embed.observed = booted({ paramPersisted: false, canonicalViable: false })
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
