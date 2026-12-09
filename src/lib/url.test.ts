import { describe, it, expect } from 'vitest'

import { isWebUrl, shareableUrl, validateWebUrl } from './url'

describe('validateWebUrl', () => {
  it('returns http(s) absolute URLs unchanged', () => {
    expect(validateWebUrl('https://atlas.example/belgium')).toBe('https://atlas.example/belgium')
    expect(validateWebUrl('http://x.test')).toBe('http://x.test')
  })

  it('rejects non-http(s), relative, empty, and nullish', () => {
    expect(validateWebUrl('javascript:alert(1)')).toBeUndefined()
    expect(validateWebUrl('/belgium/flanders')).toBeUndefined()
    expect(validateWebUrl('')).toBeUndefined()
    expect(validateWebUrl(null)).toBeUndefined()
    expect(validateWebUrl(undefined)).toBeUndefined()
  })
})

describe('shareableUrl', () => {
  const CANONICAL = 'https://wemeditate.example/uk/cambridge/monday-meditation'
  // What `window.location.href` reads in each of the three modes the widget runs in.
  const STANDALONE = 'https://sahajatlas.example/united-kingdom/cambridge/101'
  // Carries a host query on purpose: everything before the `#` belongs to the host page,
  // and this fixture is what makes it visible that we hand it on unchanged. See the
  // "known residue" note on `shareableUrl`. Since #154 the widget's route is a query
  // parameter on the host's own URL, so the two halves of this string are the host's
  // permalink and our route, and only the first is theirs.
  const EMBEDDED_QUERY =
    'https://host.example/?p=123&mc_eid=abc&atlas=/united-kingdom/cambridge/101'

  it('prefers the canonical URL off a host page', () => {
    // Not a fallback order — the event's own public page unfurls and outlives the
    // session, so it wins even where the widget's own URL would have worked.
    expect(shareableUrl(CANONICAL, STANDALONE)).toBe(CANONICAL)
    expect(shareableUrl(CANONICAL, undefined)).toBe(CANONICAL)
  })

  it("prefers the route's URL on a host's own page", () => {
    // The visitor is reading the host's site; its code and links bring the next one back there,
    // even when another site owns the canonical.
    expect(shareableUrl(CANONICAL, EMBEDDED_QUERY, { hostPage: true })).toBe(EMBEDDED_QUERY)
    // Memory mode on a host page has no route URL, so the canonical stands in.
    expect(shareableUrl(CANONICAL, undefined, { hostPage: true })).toBe(CANONICAL)
  })

  // The load-bearing no-regression check: with no canonical, the event's own widget URL is
  // what gets handed out.
  it("falls back to the event's own widget URL", () => {
    expect(shareableUrl(null, STANDALONE)).toBe(STANDALONE)
    // Host query and all — see the "known residue" note on `shareableUrl`. If this ever
    // becomes `origin + pathname + our param`, that was a deliberate decision and this is
    // the assertion it has to change.
    expect(shareableUrl(null, EMBEDDED_QUERY)).toBe(EMBEDDED_QUERY)
  })

  // Memory mode reaches this as `undefined`, because `useShareUrl` has no resolver to call.
  // The distinction that matters: offering the host page's own URL would name their article
  // and nothing about the meditation.
  it('offers nothing when there is no route URL and no canonical', () => {
    expect(shareableUrl(null, undefined)).toBeUndefined()
    expect(shareableUrl(undefined, undefined)).toBeUndefined()
  })

  it('rejects a non-http(s) candidate on either side', () => {
    // A `file://` document is linkable in the routing sense and useless as
    // a share target. A CMS value that slipped the schema must not reach a
    // share intent.
    expect(shareableUrl(null, 'file:///Users/x/demo.html')).toBeUndefined()
    expect(shareableUrl('javascript:alert(1)', STANDALONE)).toBe(STANDALONE)
    expect(shareableUrl('javascript:alert(1)', undefined)).toBeUndefined()
    expect(shareableUrl(CANONICAL, 'file:///Users/x/demo.html', { hostPage: true })).toBe(CANONICAL)
  })
})

describe('isWebUrl', () => {
  it('takes an http(s) address with a public host name', () => {
    expect(isWebUrl('https://example.org')).toBe(true)
    expect(isWebUrl(' http://www.example.co.uk/classes?day=2 ')).toBe(true)
    expect(isWebUrl('https://meet.google.com/abc-defg-hij')).toBe(true)
    expect(isWebUrl('https://xn--bcher-kva.example')).toBe(true)
    // A punycode top-level domain (.рф), which the common domain patterns refuse.
    expect(isWebUrl('https://xn--e1afmkfd.xn--p1ai')).toBe(true)
  })

  // Each of these parsed as a URL, so each used to pass, and published a link nobody can open.
  it('refuses a bare word, a dotless host, credentials, spaces and other schemes', () => {
    expect(isWebUrl('https://meet')).toBe(false)
    expect(isWebUrl('https://localhost:3000')).toBe(false)
    expect(isWebUrl('https://example.o')).toBe(false)
    expect(isWebUrl('https://user:pass@example.org')).toBe(false)
    expect(isWebUrl('https://exa mple.org')).toBe(false)
    // `new URL` would quietly encode this space as %20.
    expect(isWebUrl('https://example.org/a b')).toBe(false)
    expect(isWebUrl('ftp://example.org')).toBe(false)
    // A scheme with no `//` is a path relative to the host page, not a website.
    expect(isWebUrl('http:example.org')).toBe(false)
    expect(isWebUrl('example.org')).toBe(false)
    expect(isWebUrl('https://192.168.1.1')).toBe(false)
    expect(isWebUrl('')).toBe(false)
  })
})
