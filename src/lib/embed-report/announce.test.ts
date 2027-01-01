import type { EmbedFingerprint } from '@/loader/detect'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { announceEmbed, releaseAnnouncement, resetReportedForTest } from './announce'
import { pageIdentity } from './body'
import { READY_ATTR } from './marker'

import { fingerprint } from '@/loader/detect'

// The same boundary mock as `config/api/mutate.test.ts`: the SDK is stubbed so the real
// `reportEmbed` runs against a controlled Response, and i18n is stubbed so importing the client
// does not boot the real HTTP backend. Mocking our own `api` would defeat the point — what this
// file proves is that the send is wired, not that a spy can be called.
const sdk = vi.hoisted(() => ({ find: vi.fn(), findByID: vi.fn(), request: vi.fn() }))

vi.mock('@payloadcms/sdk', () => ({
  PayloadSDK: class {
    find = sdk.find
    findByID = sdk.findByID
    request = sdk.request
  },
}))
vi.mock('@/config/i18n', () => ({ default: { language: 'fr' } }))

const jsonResponse = (data: unknown) => ({ json: async () => data })

/** What the SDK throws on a non-2xx: the response body's `errors` array verbatim. */
class FakeSDKError extends Error {
  constructor(
    readonly errors: { message?: string }[],
    readonly status: number,
  ) {
    super(errors[0]?.message ?? 'Request failed')
  }
}

const observed: EmbedFingerprint = fingerprint(
  { topLevel: true, urlWritable: true, paramPersisted: true },
  'query',
)

/** The languages the operator publishes. */
const offered = ['en', 'nl', 'fr', 'de']

/** The page the widget is pretending to be mounted on. Read at SEND time, not fixed up front. */
const HOST_PAGE = 'https://sahajayoga.nl/lessons?utm_source=x'

/** The smallest `documentElement` the marker touches — the node lane has no DOM. */
function stubDocument() {
  const attributes = new Map<string, string>()

  vi.stubGlobal('document', {
    documentElement: {
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
      removeAttribute: (name: string) => void attributes.delete(name),
    },
  })

  return attributes
}

/**
 * The host page's URL.
 *
 * A stub rather than a fixture is the whole point of this file since the composition moved: the
 * mount is no longer handed in, it is read from here at the moment of sending — so a case can
 * change the page between calls and see the difference.
 */
function stubLocation(href: string) {
  vi.stubGlobal('location', new URL(href))
  vi.stubGlobal('window', { location: new URL(href) })
}

beforeEach(() => {
  sdk.request.mockReset()
  // Both are module state, so every case starts from a page that has not announced.
  stubDocument()
  stubLocation(HOST_PAGE)
  releaseAnnouncement()
  resetReportedForTest()
  // Node has no `requestIdleCallback`, so without this every case would sit out the real
  // `IDLE_DEADLINE_MS` timer and put seconds on a lane the edit-loop hook runs on every save.
  // The two cases that care about the wait stub it themselves.
  vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
    callback()

    return 0
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('pageIdentity', () => {
  it.each([
    // The router's own prefix, root included, and only while it path-routes.
    [
      { routing: 'path', prefix: '/fr/map' },
      { base: '/fr/map', home: null },
    ],
    [
      { routing: 'path', prefix: '' },
      { base: '', home: null },
    ],
    [
      { routing: 'query', prefix: '/fr/map' },
      { base: null, home: null },
    ],
    // A prefix SahajCloud's pattern refuses goes as it is: `clients/report` drops the key it
    // refuses and keeps the mount, so the rule has one spelling, on the endpoint that owns it.
    [
      { routing: 'path', prefix: '/?p=42' },
      { base: '/?p=42', home: null },
    ],
    // The home view's path; the world list and the root are no home view at all.
    [
      { routing: 'query', home: '/nl/amsterdam' },
      { base: null, home: '/nl/amsterdam' },
    ],
    [
      { routing: 'query', home: '/nl?atlas=x' },
      { base: null, home: '/nl' },
    ],
    [
      { routing: 'query', home: '/world' },
      { base: null, home: null },
    ],
    [
      { routing: 'query', home: '/' },
      { base: null, home: null },
    ],
  ] as const)('%o is %o', (input, expected) => {
    expect(pageIdentity(input)).toEqual(expected)
  })
})

describe('announceEmbed', () => {
  // The endpoint has no such field, and only the share link reads it.
  it('keeps `canonicalViable` to itself', async () => {
    sdk.request.mockResolvedValue(jsonResponse({ ok: true }))

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request.mock.calls[0][0].json).not.toHaveProperty('canonicalViable')
  })

  it('posts the report to the endpoint that receives it', async () => {
    const attributes = stubDocument()

    sdk.request.mockResolvedValue(
      jsonResponse({ ok: true, mount: 'https://sahajayoga.nl/lessons', stored: true }),
    )

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request).toHaveBeenCalledTimes(1)
    expect(sdk.request.mock.calls[0][0]).toMatchObject({
      method: 'POST',
      path: '/clients/report',
    })
    expect(attributes.get(READY_ATTR)).toBeDefined()
  })

  // The four field names are SahajCloud's, validated by its Zod schema — a mismatch is a 400 on
  // every send, which is exactly what this shipped with before #153.
  it('sends the mount split in two, and the endpoint spelling of the mode', async () => {
    stubDocument()
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request.mock.calls[0][0].json).toMatchObject({
      origin: 'https://sahajayoga.nl',
      pathname: '/lessons',
      mode: 'inline',
      routing: 'query',
      topLevel: true,
      urlWritable: true,
      paramPersisted: true,
    })
  })

  // `updated: false` means the server already held this observation and suppressed the write —
  // which is how reporting on every mount stays cheap, and is a success, not a refusal. The two
  // unpinned keys are spelled as SahajCloud's `ClientEmbedReportResponse` returns them, so this
  // fixture stays a response the endpoint could actually send.
  it('treats a suppressed duplicate as a successful send', async () => {
    stubDocument()
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mounts: 1, updated: false }))

    await expect(
      announceEmbed({ routing: 'query', observed, locale: 'nl', offered }),
    ).resolves.toBeUndefined()
  })

  /**
   * The guarantee this module exists for, and the one a pure test of the pieces cannot see: a
   * `.catch` that was never attached looks exactly like one that was. Both refusals name something a
   * person has to fix — 403 an origin outside `allowedDomains` (absent is refused, not read as
   * allow-all), 429 the 50-mount cap — and neither may become an exception in somebody else's page.
   */
  it.each([
    [403, 'This origin is not allowed for this API client.'],
    [429, 'This client already tracks 50 embed mounts, the maximum.'],
    [500, 'Could not record this report.'],
  ])('turns a %i into a console diagnostic rather than a throw', async (status, message) => {
    stubDocument()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    sdk.request.mockRejectedValue(new FakeSDKError([{ message }], status))

    await expect(
      announceEmbed({ routing: 'query', observed, locale: 'nl', offered }),
    ).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
    // Names the mount, so the line points at a record rather than at a request.
    expect(String(warn.mock.calls[0])).toContain('https://sahajayoga.nl/lessons')
  })

  it('still publishes the marker when the report is refused', async () => {
    const attributes = stubDocument()

    vi.spyOn(console, 'warn').mockImplementation(() => {})
    sdk.request.mockRejectedValue(new FakeSDKError([{ message: 'nope' }], 403))

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(attributes.has(READY_ATTR)).toBe(true)
  })

  it('publishes the routing it was handed, not the one the observation carries', async () => {
    const attributes = stubDocument()

    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    // A `routing=path` embed that the widget is in fact query-routing: the report still says what
    // was configured, and the marker — the verifier's evidence — says what the router does.
    const requested = fingerprint(
      { topLevel: true, urlWritable: true, paramPersisted: true },
      'path',
    )

    await announceEmbed({ routing: 'query', observed: requested, locale: 'nl', offered })

    expect(JSON.parse(attributes.get(READY_ATTR) ?? '')).toMatchObject({ routing: 'query' })
    expect(sdk.request.mock.calls[0][0].json).toMatchObject({ routing: 'path' })
  })

  // What SahajCloud files the page under beyond its address (#667): its locale, its path
  // router's base and its script's home view, on the marker the verifier reads and on the report.
  it('names the page by its base, locale and home view in path routing', async () => {
    const attributes = stubDocument()

    stubLocation('https://wemeditate.com/fr/map/nl/amsterdam?atlas=sort%3Dname')
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await announceEmbed({
      routing: 'path',
      observed,
      prefix: '/fr/map',
      locale: 'fr',
      home: '/fr',
      offered,
    })

    expect(JSON.parse(attributes.get(READY_ATTR) ?? '')).toMatchObject({
      v: 4,
      routing: 'path',
      locale: 'fr',
      base: '/fr/map',
      home: '/fr',
    })
    expect(sdk.request.mock.calls[0][0].json).toMatchObject({
      origin: 'https://wemeditate.com',
      // The page, never the route under it.
      pathname: '/fr/map',
      locale: 'fr',
      base: '/fr/map',
      home: '/fr',
    })
  })

  it('says null for a base it does not route under and a home it names none for', async () => {
    const attributes = stubDocument()

    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await announceEmbed({ routing: 'query', observed, prefix: '/lessons', locale: 'nl', offered })

    expect(JSON.parse(attributes.get(READY_ATTR) ?? '')).toMatchObject({ base: null, home: null })
    expect(sdk.request.mock.calls[0][0].json).toMatchObject({ base: null, home: null })
  })

  /**
   * The mount is read at the send site, never carried: a report built on the boot singleton named
   * whatever page the widget first loaded on, and kept naming it after a host SPA had navigated
   * somewhere else.
   */
  it('reports the page it is on when it sends, not the one it loaded on', async () => {
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    stubLocation('https://sahajayoga.nl/other-page')

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request.mock.calls[0][0].json).toMatchObject({ pathname: '/other-page' })
  })

  /**
   * The standalone dev entry and every Storybook story mount the widget with no loader behind them.
   * A marker asserting an embed nobody probed is precisely the theatre it exists to prevent.
   */
  it('publishes nothing and sends nothing when no loader observed the page', async () => {
    const attributes = stubDocument()

    await announceEmbed({ routing: 'query', observed: null, locale: 'nl', offered })

    expect(attributes.size).toBe(0)
    expect(sdk.request).not.toHaveBeenCalled()
  })

  /**
   * The asymmetry the optional mount buys, and the trap in merging these two at all: a page with
   * no mount the endpoint would store — a `blob:` document, an over-long path — still has a widget
   * that booted. Losing the attestation along with the report would take verification away from a
   * page that works.
   */
  it('publishes the marker even when the page has no reportable mount', async () => {
    const attributes = stubDocument()

    stubLocation('blob:https://sahajayoga.nl/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d')

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(attributes.has(READY_ATTR)).toBe(true)
    expect(sdk.request).not.toHaveBeenCalled()
  })

  /**
   * One POST per page load. The mount effect can run again — a locale change re-renders `Atlas`,
   * and a page builder moving the element remounts it outright — and a duplicate send is a
   * regression nothing else would catch, which is why the flag lives in this module rather than in
   * `Widget.tsx`, where no spec could reach it.
   */
  it('reports once, however many times it is called', async () => {
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })
    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })
    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  // The flag must not be spent by a Storybook story or the dev entry, or the first real mount after
  // one would stay silent.
  it('is not spent by a surface with nothing to report', async () => {
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await announceEmbed({ routing: 'query', observed: null, locale: 'nl', offered })
    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  /**
   * The asymmetry between the two halves. The marker is a fresh statement about the widget on
   * screen now, so a re-mounted widget must publish one or a verification that would have passed
   * finds no attestation. The report is bounded instead — one per page load — and that is a volume
   * decision: a host SPA across routes would file a mount per route against a 50-mount cap.
   */
  it('re-publishes the marker after a release but does not re-file the report', async () => {
    const attributes = stubDocument()

    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })
    releaseAnnouncement()

    // The marker cannot outlive the widget it vouches for.
    expect(attributes.has(READY_ATTR)).toBe(false)

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(attributes.has(READY_ATTR)).toBe(true)
    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  /**
   * A release during the idle wait — a different-key replacement releases at once — must not let
   * the old owner's report go out after its key was nulled, and must leave the next mount free to
   * file, since nothing was.
   */
  it('cancels a report released while it waits, and lets the next mount file', async () => {
    let idle: () => void = () => {}

    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      idle = callback

      return 0
    })
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    const first = announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    releaseAnnouncement()
    idle()
    await first

    expect(sdk.request).not.toHaveBeenCalled()

    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      callback()

      return 0
    })
    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  /**
   * `void announceEmbed(...)` is how the widget calls this, so anything that rejects is an
   * unhandled rejection in a page we do not own. The wait is the easiest half to leave outside the
   * try, and a host that patched `requestIdleCallback` — consent managers and perf shims do — is
   * what would find it.
   */
  it('survives a host that patched requestIdleCallback into a thrower', async () => {
    vi.stubGlobal('requestIdleCallback', () => {
      throw new Error('patched by a consent manager')
    })
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await expect(
      announceEmbed({ routing: 'query', observed, locale: 'nl', offered }),
    ).resolves.toBeUndefined()
    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  // The quieter variant: a shim that accepts the callback and never calls it. Without a deadline
  // running on both paths the promise would hang forever, the flag is already spent, and the
  // report would simply never be sent.
  it('still reports when a patched requestIdleCallback never calls back', async () => {
    vi.stubGlobal('requestIdleCallback', () => undefined)
    sdk.request.mockResolvedValue(jsonResponse({ ok: true, mount: 'x', stored: true }))

    await expect(
      announceEmbed({ routing: 'query', observed, locale: 'nl', offered }),
    ).resolves.toBeUndefined()
    expect(sdk.request).toHaveBeenCalledTimes(1)
  })
})

describe('the translations a host names', () => {
  /** The host's `<head>`, as `alternateLinks` queries it. */
  const stubHead = (rows: [tag: string, href: string][]) => {
    Object.assign(document, {
      head: { querySelectorAll: () => rows.map(([hreflang, href]) => ({ hreflang, href })) },
    })
  }

  const sent = () => sdk.request.mock.calls[0][0].json

  beforeEach(() => {
    sdk.request.mockResolvedValue(jsonResponse({ ok: true }))
  })

  it('sends the head rows and the script list, a junk row costing only itself', async () => {
    stubHead([
      ['fr', 'https://sahajayoga.nl/fr/lessons'],
      ['de', 'https://['],
    ])

    await announceEmbed({
      routing: 'query',
      observed,
      locale: 'nl',
      offered,
      alternates: 'en|/en/lessons',
    })

    expect(sent().pathname).toBe('/lessons')
    expect(sent().alternates).toEqual([
      { locale: 'en', origin: 'https://sahajayoga.nl', pathname: '/en/lessons' },
      { locale: 'fr', origin: 'https://sahajayoga.nl', pathname: '/fr/lessons' },
    ])
  })

  it('sends no key when the page names nothing usable', async () => {
    stubHead([['fr', 'https://elsewhere.example/fr']])

    await announceEmbed({ routing: 'query', observed, locale: 'nl', offered })

    expect(sent()).not.toHaveProperty('alternates')
  })

  // A framed script embed names the frame's own page, which is the page `currentMount` reports, so
  // its `<head>` describes the same page as any top-level embed's.
  it("reads a frame's own head beside the script list", async () => {
    stubHead([['fr', 'https://sahajayoga.nl/fr/lessons']])

    await announceEmbed({
      routing: 'query',
      observed: fingerprint({ topLevel: false, urlWritable: true, paramPersisted: true }, 'query'),
      locale: 'nl',
      offered,
      alternates: 'de|/de/lessons',
    })

    expect(sent().mode).toBe('iframe')
    expect(sent().alternates).toEqual([
      { locale: 'de', origin: 'https://sahajayoga.nl', pathname: '/de/lessons' },
      { locale: 'fr', origin: 'https://sahajayoga.nl', pathname: '/fr/lessons' },
    ])
  })

  // A path-routed deep link is served with the rows of its own route, which are no map pages.
  it.each([
    ['https://wemeditate.com/en/map/', '/en/map', '/fr/map', 1],
    ['https://wemeditate.com/en/карта', '/en/карта', '/fr/map', 1],
    ['https://wemeditate.com/en/map/nl', '/en/map', '/fr/map/nl', 0],
  ])('in path routing, at %s under %s, names %s %i time(s)', async (href, prefix, row, count) => {
    stubLocation(href)
    stubHead([['fr', `https://wemeditate.com${row}`]])

    await announceEmbed({ routing: 'path', observed, prefix, locale: 'en', offered })

    expect(sent().alternates ?? []).toHaveLength(count)
  })
})

describe('announceEmbed for a mobile app', () => {
  // As the standalone entry hands its router to `App`.
  const announceApp = (channel = false) =>
    announceEmbed({
      routing: 'path',
      prefix: '',
      observed: null,
      locale: 'fr',
      offered,
      app: { channel },
    })

  beforeEach(() => {
    stubLocation('https://sahajatlas.com/gb/london')
    sdk.request.mockResolvedValue(jsonResponse({ ok: true }))
  })

  it.each([true, false])('reports our own page, with the channel as %s', async (channel) => {
    const attributes = stubDocument()

    await announceApp(channel)

    expect(sdk.request).toHaveBeenCalledOnce()
    const { json } = sdk.request.mock.calls[0][0]

    expect(json).toMatchObject({
      origin: 'https://sahajatlas.com',
      pathname: '/',
      mode: 'inline',
      topLevel: true,
      routing: 'path',
      channel,
    })
    expect(json).not.toHaveProperty('locale')
    // Nothing verifies an app's page, so it attests nothing either.
    expect(attributes.size).toBe(0)
  })

  // Anybody can frame `sahajatlas.com/?key=<an app key>`, and `main.tsx` ships a framed standalone
  // page itself, so the report may not assert the top-level document it usually sits in.
  it('reports a framed page as a framed one', async () => {
    const location = new URL('https://sahajatlas.com/gb/london')

    vi.stubGlobal('window', { location, self: {}, top: {} })

    await announceApp()

    expect(sdk.request.mock.calls[0][0].json).toMatchObject({ mode: 'iframe', topLevel: false })
  })

  it('turns a refused report into a console warning, never a rejection', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    sdk.request.mockRejectedValue(new FakeSDKError([{ message: 'Not allowed.' }], 403))

    await expect(announceApp()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })
})
