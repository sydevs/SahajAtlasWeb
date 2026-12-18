import { describe, expect, it } from 'vitest'

import { readSource, sourceFiles } from '@/test-support/source-tree'

/**
 * Where `announceEmbed` is called from is the guarantee, not a detail — so it is pinned here the
 * way `href.test.ts` pins the app's JSX anchors (#153). A boundary's `componentDidCatch` runs in
 * the commit's layout phase and a parent's `useEffect` in the passive phase after it, so a call
 * from the widget's root publishes a marker over the "could not be loaded" screen, for good.
 */

/** The module that declares it — its own signature is not a call site. */
const DEFINITION = 'lib/embed-announce.ts'

describe('the announce call site', () => {
  const callers = sourceFiles({ includeStories: true })
    .filter((path) => /\bannounceEmbed\s*\(/.test(readSource(path)))
    .filter((path) => path !== DEFINITION)
    .sort()

  it('is App.tsx and nowhere else', () => {
    expect(callers).toEqual(['App.tsx'])
  })

  /**
   * The specific relocation, asserted from the other end: `Widget.tsx` is above the app error
   * boundary, so an effect there is the placement this test exists to prevent. It may still hand
   * the routing DOWN — that is `mountDecision`'s answer travelling to the component that attests it.
   */
  it('is not the widget root, which sits above the boundary', () => {
    const widget = readSource('Widget.tsx')

    expect(widget).not.toMatch(/\bannounceEmbed\s*\(/)
    expect(widget).toMatch(/routing=\{attested\}/)
  })

  // The other half of the pair: the two boundaries that replace the whole widget take the marker
  // back down. A drawer boundary deliberately does not — see the comment in App.tsx.
  it('clears the marker from both widget-level boundaries', () => {
    const app = readSource('App.tsx')

    expect(app.match(/clearReadiness/g) ?? []).toHaveLength(3)
  })
})

// The app's report is kept out of every embed's bundle by having one caller, the standalone entry.
describe('the announceApp call site', () => {
  it('is main.tsx, once, and nowhere else', () => {
    const calls = sourceFiles({ includeStories: true })
      .filter((path) => path !== 'lib/app-announce.ts')
      .flatMap((path) => (readSource(path).match(/\bannounceApp\s*\(/g) ?? []).map(() => path))

    expect(calls).toEqual(['main.tsx'])
  })
})
