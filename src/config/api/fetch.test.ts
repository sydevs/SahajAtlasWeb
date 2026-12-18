import type { RegionNode } from '@/types'

import { QueryObserver } from '@tanstack/react-query'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import atlasAuth from './auth'
import { applyRequestContext, interceptFetch } from './client'
import api, {
  countriesQuery,
  geojsonQuery,
  regionsQuery,
  searchedRegionRoute,
  shapeEventDoc,
  translationsQuery,
} from './fetch'

import livePreview, { LIVE_PREVIEW_INACTIVE } from '@/config/live-preview/protocol'
import { previewRequestDecorator } from '@/config/live-preview/request'
import { eventsQuery, regionQuery } from '@/config/api'
import { MAX_RETRY_DELAY, queryClient } from '@/config/query-client'
import { DEFAULT_FILTERS, type EventFilters } from '@/lib/shape'
import { EventDocSchema } from '@/types'
import de from '@/config/a11y/de.json'

// This mocks `@payloadcms/sdk` at the boundary: the `PayloadSDK` constructor returns a stub whose
// `find`, `findByID` and `request` are what the fetchers call. It also mocks i18n, so importing the
// client boots neither the real HTTP backend nor the language detector.
// `vi.hoisted` runs before the hoisted `vi.mock` factory, so `sdk` is already spied at construction.
const sdk = vi.hoisted(() => ({
  find: vi.fn(),
  findByID: vi.fn(),
  findGlobal: vi.fn(),
  request: vi.fn(),
}))

vi.mock('@payloadcms/sdk', () => ({
  // This is a class, so `new PayloadSDK(...)` in `client.ts` constructs cleanly.
  // Each instance's methods point at the shared hoisted spies the tests drive.
  PayloadSDK: class {
    find = sdk.find
    findByID = sdk.findByID
    findGlobal = sdk.findGlobal
    request = sdk.request
  },
}))
// Mutable, so a test can change the language the way `applyLocale` does and show what the
// caches keyed on it do next. `beforeEach` puts it back.
const i18nMock = vi.hoisted(() => ({ resolvedLanguage: 'fr' }))

// What a caller hands a locale-keyed fetcher. It matches the stub above, so a call that reads the
// active language instead still passes here — the localized-tree cases below ask for another.
const LOCALE = 'fr'

vi.mock('@/config/i18n', () => ({ default: i18nMock }))

// This is a stubbed SDK Response. `sdk.request` resolves to a Response, and `requestJson` reads `.json()`.
const jsonResponse = (data: unknown) => ({ json: async () => data })

// ⚠ **Every stubbed wholesale read must carry a page count** (#253). A stub that omits it leaves
// the walk unable to tell one page from a truncated read, which is the state `readAllPages`
// refuses.

beforeEach(() => {
  sdk.find.mockReset()
  sdk.findByID.mockReset()
  sdk.findGlobal.mockReset()
  sdk.request.mockReset()
  // This resets the shared preview singleton, so only tests that opt in see preview mode.
  Object.assign(livePreview, LIVE_PREVIEW_INACTIVE)
  // ⚠ **The REAL decorator, never a stand-in** (#217). With the field null, every header
  // expectation below passes against a seam that never fires.
  livePreview.decorateRequest = previewRequestDecorator
  // `loadRegions` and `loadGeojson` cache through the shared QueryClient.
  // This clears that cache, so each test re-reads the mocked data instead of a previous test's cached data.
  queryClient.clear()
  i18nMock.resolvedLanguage = 'fr'
})

describe('applyRequestContext (auth + locale + preview on every request)', () => {
  // The interceptor mutates a URL and Headers pair in place. This builds a fresh pair and applies it.
  const context = (href = 'https://cloud.example/api/regions') => {
    const url = new URL(href)
    const headers = new Headers()

    applyRequestContext(url, headers)

    return { url, headers }
  }

  it('attaches the clients API-Key and resolved locale to every request', () => {
    atlasAuth.apiKey = 'test-key-123'

    const { url, headers } = context()

    expect(headers.get('Authorization')).toBe('clients API-Key test-key-123')
    expect(url.searchParams.get('locale')).toBe('fr')
  })

  it('adds the locale without dropping existing query params', () => {
    atlasAuth.apiKey = 'k'

    const { url } = context('https://cloud.example/api/regions?depth=1')

    expect(url.searchParams.get('depth')).toBe('1')
    expect(url.searchParams.get('locale')).toBe('fr')
  })

  it('omits the Authorization header when no api key is set', () => {
    atlasAuth.apiKey = null

    expect(context().headers.get('Authorization')).toBeNull()
  })

  it('forwards the live-preview token header and draft=true for an active session', () => {
    atlasAuth.apiKey = 'k'
    livePreview.active = true
    livePreview.token = 'preview-token'

    const { url, headers } = context()

    expect(headers.get('x-sahajcloud-preview-secret')).toBe('preview-token')
    expect(url.searchParams.get('draft')).toBe('true')
    expect(url.searchParams.get('locale')).toBe('fr')
  })

  it('keeps draft=true for a SCOPED session, or an unpublished translation cannot be previewed', () => {
    // The guards a translations session drops are UI restraints (#211). This is not one: the
    // translator is previewing a saved-but-unpublished global, and `draft=true` is what fetches
    // it. Dropping it for a scoped session would leave them previewing what is already live.
    atlasAuth.apiKey = 'k'
    livePreview.active = true
    livePreview.token = 'preview-token'
    livePreview.scope = 'sy-atlas-translations'

    const { url, headers } = context()

    expect(headers.get('x-sahajcloud-preview-secret')).toBe('preview-token')
    expect(url.searchParams.get('draft')).toBe('true')
  })

  it('does not forward draft/token when the session carries no token', () => {
    atlasAuth.apiKey = 'k'
    livePreview.active = true
    livePreview.token = null

    const { url, headers } = context()

    expect(headers.get('x-sahajcloud-preview-secret')).toBeNull()
    expect(url.searchParams.get('draft')).toBeNull()
  })

  it('sends exactly the same request with no decorator registered, session or not', () => {
    // This is what the embedded `<sahaj-atlas>` element gets: the field is null in its graph,
    // which holds no module that could fill it (#217). Driven against a VERIFIED session on
    // purpose — an inactive one would pass whether the field is consulted or not.
    atlasAuth.apiKey = 'k'
    livePreview.active = true
    livePreview.token = 'preview-token'
    livePreview.decorateRequest = null

    const { url, headers } = context()

    expect(headers.get('x-sahajcloud-preview-secret')).toBeNull()
    expect([...headers.keys()]).toEqual(['authorization'])
    expect(url.search).toBe('?locale=fr')
  })

  // The end-to-end seam: `interceptFetch` parses a URL the SDK already serialized, with
  // bracket-encoded `select` and `populate`, so neither set of params may clobber the other. The
  // pure-function cases above cannot cover that.
  it('adds locale + auth without dropping the SDK-serialized select/depth params', async () => {
    atlasAuth.apiKey = 'k'
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }))

    await interceptFetch('https://cloud.example/api/events?select%5Btitle%5D=true&depth=0', {
      method: 'GET',
      headers: {},
    })

    const [calledUrl, calledInit] = fetchSpy.mock.calls[0]

    fetchSpy.mockRestore()
    const url = new URL(calledUrl.toString())

    // The SDK's bracket-serialized params survive the `new URL` round trip.
    expect(url.searchParams.get('select[title]')).toBe('true')
    expect(url.searchParams.get('depth')).toBe('0')
    // The interceptor then layers its own locale and auth on top.
    expect(url.searchParams.get('locale')).toBe('fr')
    expect(new Headers(calledInit?.headers).get('Authorization')).toBe('clients API-Key k')
  })
})

describe('getGeojson', () => {
  it('reads the feed via the raw request helper with select + populate and parses it', async () => {
    sdk.request.mockResolvedValue(
      jsonResponse({
        type: 'FeatureCollection',
        totalPages: 1,
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [4.35, 50.85] },
            properties: {
              id: 1,
              eventType: 'offline',
              languages: ['en'],
              region: { id: 9, slug: 'brussels', level: 'city' },
            },
          },
        ],
      }),
    )

    const geojson = await api.getGeojson('fr')

    const [options] = sdk.request.mock.calls[0] as [{ path: string; args: Record<string, unknown> }]

    expect(options.path).toBe('/events/geojson')
    expect(options.args.select).toBeTruthy()
    expect(options.args.populate).toBeTruthy()
    // This is the one spec that pins what the feed request sends. Both bounds are SahajCloud's
    // and either is a 400, not a truncation (#253).
    expect(options.args.pagination).toBeUndefined()
    expect(options.args.limit).toBe(2000)
    expect(options.args.page).toBe(1)
    expect(options.args.sort).toEqual(['id'])
    expect(geojson.features[0].properties.region.slug).toBe('brussels')
    // The ranking needs the stage here, which the event read does not cover.
    // `confidenceScore` is named because nothing displays it, so nothing should fetch it.
    expect((options.args.select as Record<string, unknown>).verificationStage).toBe(true)
    expect(options.args.select).not.toHaveProperty('confidenceScore')
    // The title rides on the feed, in the request's locale.
    expect((options.args.select as Record<string, unknown>).title).toBe(true)
    expect(options.args.locale).toBe('fr')
  })

  it('keys the feed by locale and names that locale on its request, so a switch refetches', async () => {
    sdk.request.mockImplementation((options: { args: { locale: string } }) =>
      Promise.resolve(
        jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: null,
              properties: {
                id: 1,
                title: options.args.locale,
                eventType: 'online',
                languages: ['en'],
                region: { id: 9, slug: 'brussels', level: 'city' },
              },
            },
          ],
          totalPages: 1,
        }),
      ),
    )

    expect(geojsonQuery('fr').queryKey).toEqual(['geojson', 'fr'])
    expect(geojsonQuery('de').queryKey).not.toEqual(geojsonQuery('fr').queryKey)

    const french = await queryClient.fetchQuery(geojsonQuery('fr'))
    const german = await queryClient.fetchQuery(geojsonQuery('de'))

    expect(french.features[0].properties.title).toBe('fr')
    expect(german.features[0].properties.title).toBe('de')
    expect(sdk.request).toHaveBeenCalledTimes(2)
    expect(queryClient.getQueryData(geojsonQuery('fr').queryKey)).toBe(french)
  })

  it('holds the previous locale while the next one fetches, so the map keeps its pins', async () => {
    let release = (): void => {}

    sdk.request.mockImplementation((options: { args: { locale: string } }) =>
      options.args.locale === 'fr'
        ? Promise.resolve(
            jsonResponse({
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  geometry: null,
                  properties: {
                    id: 1,
                    title: 'fr',
                    eventType: 'online',
                    languages: ['en'],
                    region: { id: 9, slug: 'brussels', level: 'city' },
                  },
                },
              ],
              totalPages: 1,
            }),
          )
        : new Promise((resolve) => {
            release = () =>
              resolve(jsonResponse({ type: 'FeatureCollection', features: [], totalPages: 1 }))
          }),
    )

    const observer = new QueryObserver(queryClient, geojsonQuery('fr'))
    const unsubscribe = observer.subscribe(() => {})

    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBeTruthy())

    // The language switch: the same observer, now on the German key, which has never been fetched.
    observer.setOptions(geojsonQuery('de'))

    const switching = observer.getCurrentResult()

    expect(switching.isFetching).toBe(true)
    expect(switching.data?.features[0]?.properties.title).toBe('fr')

    release()
    await vi.waitFor(() => expect(observer.getCurrentResult().isFetching).toBe(false))

    expect(observer.getCurrentResult().data?.features).toEqual([])

    unsubscribe()
  })
})

// Production fits each of these reads in one page (#253), so the stubs below are the only place
// the fan-out over pages 2…N is exercised at all.
describe('the three wholesale reads walk every page', () => {
  const regionDoc = (id: number) => ({
    id,
    slug: `region-${id}`,
    name: `Region ${id}`,
    level: 'country',
    parent: null,
    webPath: `/region-${id}`,
  })

  const feedFeature = (id: number) => ({
    type: 'Feature',
    geometry: null,
    properties: {
      id,
      title: `Event ${id}`,
      eventType: 'online',
      languages: ['en'],
      region: { id: 9, slug: 'brussels', level: 'city' },
    },
  })

  it('getRegions returns every page of the region tree, bounded and uniquely sorted', async () => {
    sdk.find.mockImplementation((options: { page: number }) =>
      Promise.resolve({ docs: [regionDoc(options.page)], totalPages: 3 }),
    )

    const regions = await api.getRegions('fr')

    expect(regions.map((region) => region.id)).toEqual([1, 2, 3])
    expect(sdk.find.mock.calls.map(([options]) => options.page)).toEqual([1, 2, 3])
    expect(sdk.find.mock.calls[0][0]).toMatchObject({
      limit: 2000,
      sort: ['name', 'id'],
      locale: 'fr',
    })
    expect(sdk.find.mock.calls[0][0].pagination).toBeUndefined()
  })

  it('getGeojson returns every page of the feed', async () => {
    sdk.request.mockImplementation((options: { args: { page: number } }) =>
      Promise.resolve(
        jsonResponse({
          type: 'FeatureCollection',
          features: [feedFeature(options.args.page)],
          totalPages: 2,
        }),
      ),
    )

    const geojson = await api.getGeojson('fr')

    // ⚠ This also pins the page count being read off the RAW response: every zod schema here
    // strips the pagination foreign members, so a loop reading it after parsing fetches one page.
    expect(geojson.features.map((feature) => feature.properties.id)).toEqual([1, 2])
    expect(sdk.request.mock.calls.map(([options]) => options.args.page)).toEqual([1, 2])
  })

  it('refuses a feed whose page count never ends, rather than fetching forever', async () => {
    sdk.request.mockResolvedValue(
      jsonResponse({ type: 'FeatureCollection', features: [], totalPages: 5000 }),
    )

    await expect(api.getGeojson('fr')).rejects.toThrow(/over the \d+-page cap/)
  })
})

// The loaders spread the same contract the screens observe, and add only what is theirs.
describe('the wholesale loaders and the screens that observe the same caches', () => {
  const stubBackend = () => {
    sdk.find.mockResolvedValue({ docs: [], totalPages: 1 })
    sdk.request.mockResolvedValue(
      jsonResponse({ type: 'FeatureCollection', features: [], totalPages: 1 }),
    )
  }

  it('leave what they fetched under the key each screen reads, so a screen asks for nothing', async () => {
    stubBackend()

    await api.getCountries()

    expect(queryClient.getQueryData(geojsonQuery('fr').queryKey)).toEqual({
      type: 'FeatureCollection',
      features: [],
    })
    expect(queryClient.getQueryData(regionsQuery('fr').queryKey)).toEqual([])

    const observer = new QueryObserver(queryClient, geojsonQuery('fr'))
    const unsubscribe = observer.subscribe(() => {})

    unsubscribe()

    expect(observer.getCurrentResult().isFetching).toBe(false)
    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  it('make one attempt at a failing read, and leave retrying to whoever observes it', async () => {
    // A loader runs INSIDE a query that already retries. A second policy here would multiply
    // with that one, so `retry: false` is the loader's own and the contract names none.
    vi.useFakeTimers()

    try {
      sdk.find.mockRejectedValue(Object.assign(new Error('HTTP 503'), { status: 503 }))
      sdk.request.mockRejectedValue(Object.assign(new Error('HTTP 503'), { status: 503 }))

      const failure = api.getCountries().catch((error: unknown) => error)

      // Past the longest backoff, so a retry that was coming has come.
      await vi.advanceTimersByTimeAsync(MAX_RETRY_DELAY + 1)

      expect(await failure).toBeInstanceOf(Error)
      expect(sdk.request).toHaveBeenCalledTimes(1)
      expect(sdk.find).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }

    expect(geojsonQuery('fr')).not.toHaveProperty('retry')
    expect(regionsQuery('fr')).not.toHaveProperty('retry')
  })
})

describe('getRegion (region-tree derivation)', () => {
  // This builds one geojson feature.
  // Ancestry is walked from the regions dict, through `region.id`.
  // Geometry is null for online events.
  // `next` seeds the roll-up ordering.
  const feature = ({
    id,
    regionId,
    slug,
    eventType = 'offline',
    coordinates,
    next,
    verificationStage = 'verified',
  }: {
    id: number
    regionId: number
    slug: string
    eventType?: 'offline' | 'online'
    coordinates?: [number, number]
    next?: string
    verificationStage?: string
  }) => ({
    type: 'Feature',
    geometry: coordinates ? { type: 'Point', coordinates } : null,
    properties: {
      id,
      title: `Event ${id}`,
      eventType,
      languages: ['nl'],
      region: { id: regionId, slug, level: 'city' },
      schedule: next ? { firstDate: '2026-01-01T00:00:00Z', upcomingDates: [next] } : undefined,
      verificationStage,
    },
  })

  // Belgium (id 28) with three city children: Antwerpen (473) holds 2 located events and 1 online,
  // Brussels (470) 1 located; Ghent (475) has an online event only, so it gets no card.
  // The wholesale regions read returns the whole tree with each node's parent link, and ancestry is
  // walked from those links, not from the feed.
  const tree = [
    {
      id: 28,
      slug: 'belgium',
      level: 'country',
      name: 'Belgium',
      parent: null,
      webPath: '/belgium',
      webUrl: 'https://atlas.example/belgium',
    },
    {
      id: 473,
      slug: 'antwerpen',
      level: 'city',
      name: 'Antwerpen',
      parent: 28,
      webPath: '/belgium/antwerpen',
    },
    {
      id: 470,
      slug: 'brussels',
      level: 'city',
      name: 'Brussels',
      parent: 28,
      webPath: '/belgium/brussels',
    },
    { id: 475, slug: 'ghent', level: 'city', name: 'Ghent', parent: 28, webPath: '/belgium/ghent' },
  ]
  const countryFeed = [
    feature({ id: 1, regionId: 473, slug: 'antwerpen', coordinates: [4.4, 51.2] }),
    feature({ id: 2, regionId: 473, slug: 'antwerpen', coordinates: [4.41, 51.21] }),
    feature({ id: 3, regionId: 470, slug: 'brussels', coordinates: [4.35, 50.85] }),
    feature({
      id: 4,
      regionId: 475,
      slug: 'ghent',
      eventType: 'online',
      next: '2026-08-01T00:00:00Z',
    }),
    feature({
      id: 5,
      regionId: 473,
      slug: 'antwerpen',
      eventType: 'online',
      next: '2026-07-20T00:00:00Z',
    }),
  ]

  // `getRegion` makes two reads.
  // It reads the wholesale region tree, through `sdk.find` on `regions`.
  // It reads the feed, through `sdk.request` on `/events/geojson`.
  const mockBackend = (feed = countryFeed, nodes: unknown[] = tree) => {
    sdk.find.mockResolvedValue({ docs: nodes, totalPages: 1 })
    sdk.request.mockResolvedValue(
      jsonResponse({ type: 'FeatureCollection', features: feed, totalPages: 1 }),
    )
    // A country's or state's own outline: none, as SahajCloud answers a place it has no shape for.
    sdk.findByID.mockImplementation(({ id }: { id: number }) => Promise.resolve({ id }))
  }

  it('hands every list the one ancestry the feed derived for a class', async () => {
    mockBackend()

    const near = (await api.getEvents(51.2, 4.4, DEFAULT_FILTERS, LOCALE)).find(
      (event) => event.id === 1,
    )
    const calendar = (await api.getCalendarEvents(DEFAULT_FILTERS, LOCALE)).find(
      (event) => event.id === 1,
    )

    expect(near?.ancestry?.map((node) => node.name)).toEqual(['Antwerpen', 'Belgium'])
    expect(near?.ancestry).toBe(calendar?.ancestry)
  })

  // ⚠ The backend here answers the locale the REQUEST carried, so a tree filled from another
  // language's response fails rather than passing on the key alone (#694).
  const localizedTree = () => {
    sdk.find.mockImplementation(({ locale }: { locale: string }) =>
      Promise.resolve({
        docs: tree.map((node) =>
          node.id === 28 ? { ...node, webUrl: `https://atlas.example/${locale}/belgium` } : node,
        ),
        totalPages: 1,
      }),
    )
    sdk.request.mockResolvedValue(
      jsonResponse({ type: 'FeatureCollection', features: countryFeed, totalPages: 1 }),
    )
    sdk.findByID.mockImplementation(({ id }: { id: number }) => Promise.resolve({ id }))
  }

  it('names a place in the language its tree was read in, not the one read first', async () => {
    localizedTree()

    const french = await api.getRegion('belgium', 'fr')
    // i18next still says `fr`, so a fetcher reading the active language answers the French tree
    // here and this case goes red — which is the whole of #694 one layer out from the tree's key.
    const german = await api.getRegion('belgium', 'de')

    expect(french.webUrl).toBe('https://atlas.example/fr/belgium')
    expect(german.webUrl).toBe('https://atlas.example/de/belgium')
  })

  // The boot warms the locale `applyLocale` will resolve to, which is deliberately NOT the
  // resolved language yet (`bootLocale`). A fetcher leaving its locale to `applyRequestContext`
  // fills that key with the language i18next still says, which is #694 one layer in.
  it('warms the boot locale with the tree that locale answers, not the resolved one', async () => {
    localizedTree()

    api.warmCaches('de')
    await queryClient.getQueryCache().find({ queryKey: regionsQuery('de').queryKey })?.promise

    const belgium = queryClient
      .getQueryData<RegionNode[]>(regionsQuery('de').queryKey)
      ?.find((node) => node.id === 28)

    expect(belgium?.webUrl).toBe('https://atlas.example/de/belgium')
  })

  it('cards every child with a located event, counting its online ones, and rolls up online', async () => {
    mockBackend()

    const region = await api.getRegion('belgium', LOCALE)

    // This asserts the core derivations: level, path, canonical URL, and bounds of located events.
    // The tree gives Belgium no `isoCode`, so it has no country code rather than an error.
    expect(region.level).toBe('country')
    expect(region.countryCode).toBeUndefined()
    expect(region.path).toBe('/belgium')
    expect(region.webUrl).toBe('https://atlas.example/belgium')
    expect(region.bounds).toEqual([4.35, 50.85, 4.41, 51.21])
    // `eventCount` stays total, online events included, so an online-only subtree still renders.
    expect(region.eventCount).toBe(5)

    // Each card counts every class its own page lists, online ones included: Antwerpen's 2 located
    // and 1 online, Brussels' 1. The busiest region cards first. Ghent, online-only, gets no card.
    expect(region.subregions.map((child) => [child.slug, child.eventCount])).toEqual([
      ['antwerpen', 3],
      ['brussels', 1],
    ])
    expect(region.subregions[0].path).toBe('/belgium/antwerpen')
    // Brussels holds exactly one class, so its row opens it. Antwerpen holds two, plus online.
    expect(region.subregions[0].singleEventPath).toBeUndefined()
    expect(region.subregions[1].singleEventPath).toBe('/belgium/brussels/3')

    // This asserts no promotion: a country lists no events inline. Child events live on child cards instead.
    expect(region.events).toHaveLength(0)

    // Both online events, from Ghent and Antwerpen, roll up, ordered by soonest next occurrence.
    expect(region.onlineEvents.map((event) => event.id)).toEqual([5, 4])
    expect(region.onlineEvents.every((event) => event.eventType === 'online')).toBe(true)
  })

  // One in-person class beside an online one is two to choose from: the row counts both and opens
  // the place's list, not the in-person class.
  it('counts an online class beside a place’s one in-person class', async () => {
    mockBackend([
      ...countryFeed,
      feature({ id: 6, regionId: 470, slug: 'brussels', eventType: 'online' }),
    ])

    const brussels = (await api.getRegion('belgium', LOCALE)).subregions.find(
      (child) => child.slug === 'brussels',
    )

    expect(brussels?.eventCount).toBe(2)
    expect(brussels?.singleEventPath).toBeUndefined()
  })

  // A place holding one class and nothing else opens that class, so its page carries the class's
  // own address — derived beside the rows' own, off one reading of the list.
  it('names the one class a place holds, and keeps the page under a filter', async () => {
    mockBackend()

    expect((await api.getRegion('brussels', LOCALE)).singleEventPath).toBe('/belgium/brussels/3')
    // Belgium cards two child places and rolls up online classes: a list worth showing.
    expect((await api.getRegion('belgium', LOCALE)).singleEventPath).toBeUndefined()
    // Under a filter the one class left is only what passed it, so the list stays.
    expect(
      (await api.getRegion('brussels', LOCALE, { ...DEFAULT_FILTERS, region: 'brussels' }))
        .singleEventPath,
    ).toBeUndefined()
  })

  // The place search on a city's page narrows to the box SahajCloud holds for it; a country's
  // keeps its country scope alone.
  it('carries the place’s own box for its search', async () => {
    const box = [4.24, 50.76, 4.48, 50.91]

    mockBackend(countryFeed, [
      ...tree.filter((node) => node.id !== 470),
      { ...tree.find((node) => node.id === 470), bbox: box },
    ])

    expect((await api.getRegion('brussels', LOCALE)).searchArea).toEqual({
      name: 'Brussels',
      bounds: box,
    })
    expect((await api.getRegion('belgium', LOCALE)).searchArea).toBeNull()
  })

  // A filtered link (`/belgium?format=online`) shows filtered pins. The list and the counts must
  // agree with them, while framing still covers every class.
  it('counts and lists only what the filters let through, framing on everything', async () => {
    mockBackend()

    const region = await api.getRegion('belgium', LOCALE, { ...DEFAULT_FILTERS, format: 'online' })

    expect(region.subregions).toHaveLength(0)
    expect(region.onlineEvents.map((event) => event.id)).toEqual([5, 4])
    expect(region.eventCount).toBe(2)
    expect(region.bounds).toEqual([4.35, 50.85, 4.41, 51.21])
  })

  // The home list counts through the same predicate as the pins, and a country nothing matches
  // drops out rather than listing at zero.
  it('counts countries only by what the filters let through, and drops a country with none', async () => {
    mockBackend()

    const count = async (filters?: EventFilters) =>
      (await api.getCountries(filters)).map(({ slug, eventCount }) => ({ slug, eventCount }))

    expect(await count()).toEqual([{ slug: 'belgium', eventCount: 5 }])
    expect(await count(DEFAULT_FILTERS)).toEqual(await count())
    expect(await count({ ...DEFAULT_FILTERS, format: 'online' })).toEqual([
      { slug: 'belgium', eventCount: 2 },
    ])
    expect(await count({ ...DEFAULT_FILTERS, languages: ['xx'] })).toEqual([])
  })

  // Live preview writes `regionQuery(slug, locale)` and the boot warm-up writes
  // `countriesQuery()`; an unfiltered read under any other key would silently miss both.
  it('keys an unfiltered place list exactly as its writers do, and a filtered one apart', () => {
    expect(regionQuery('belgium', 'en', DEFAULT_FILTERS).queryKey).toEqual([
      'region',
      'belgium',
      'en',
    ])
    expect(countriesQuery(DEFAULT_FILTERS).queryKey).toEqual(['countries'])

    const filtered: EventFilters[] = [
      { ...DEFAULT_FILTERS, format: 'online' },
      { ...DEFAULT_FILTERS, region: 'antwerpen' },
    ]

    for (const filters of filtered) {
      expect(regionQuery('belgium', 'en', filters).queryKey).not.toEqual(
        regionQuery('belgium', 'en').queryKey,
      )
      expect(countriesQuery(filters).queryKey).not.toEqual(countriesQuery().queryKey)
    }
  })

  // The home list's "Online Classes" badge. It counted the feed in the view, where a region cut
  // cannot be applied, so the badge disagreed with every card under it.
  it('counts online classes under the region cut, not worldwide', async () => {
    mockBackend()

    expect(await api.getOnlineCount()).toBe(2)
    expect(await api.getOnlineCount({ ...DEFAULT_FILTERS, region: 'antwerpen' })).toBe(1)
    expect(await api.getOnlineCount({ ...DEFAULT_FILTERS, region: 'brussels' })).toBe(0)
  })

  // A cold entry here makes the root drawer suspend straight after the app's boundary reveals,
  // and React 19 holds each fallback it shows for at least 300 ms.
  it('warms the unfiltered country list the root view reads, at boot', async () => {
    mockBackend()

    api.warmCaches('fr')

    const { queryKey } = countriesQuery(DEFAULT_FILTERS)

    await vi.waitFor(() => expect(queryClient.getQueryData(queryKey)).toBeDefined())
    expect(queryClient.getQueryData(queryKey)).toEqual(await api.getCountries(DEFAULT_FILTERS))
    // Derived from the tree and the feed already in flight: no read of its own.
    expect(sdk.find).toHaveBeenCalledTimes(1)
    expect(sdk.request).toHaveBeenCalledTimes(1)
  })

  it("reads a country's code off its isoCode, never its slug", async () => {
    const isoTree = [
      { id: 9, slug: 'germany', isoCode: 'de', level: 'country', name: 'Germany', parent: null, webPath: '/germany' }, // prettier-ignore
      { id: 10, slug: 'fr', level: 'country', name: 'France', parent: null, webPath: '/fr' },
    ]

    mockBackend(
      [
        feature({ id: 1, regionId: 9, slug: 'germany', coordinates: [13.4, 52.5] }),
        feature({ id: 2, regionId: 10, slug: 'fr', coordinates: [2.35, 48.85] }),
      ],
      isoTree,
    )

    // `Intl.DisplayNames({ type: 'region' })` is case-sensitive, so a lowercase code would echo
    // back through `fallback: 'code'` and the views would render "de" instead of the name.
    const germany = await api.getRegion('germany', LOCALE)

    expect(germany.countryCode).toBe('DE')
    expect(new Intl.DisplayNames('en', { type: 'region' }).of(germany.countryCode!)).toBe('Germany')

    expect((await api.getRegion('fr', LOCALE)).countryCode).toBeUndefined()
  })

  describe('the outline', () => {
    const shape = {
      type: 'Polygon',
      coordinates: [
        [
          [3, 50],
          [6, 50],
          [6, 52],
          [3, 50],
        ],
      ],
    }

    it('reads a country’s or state’s shape alone, by id', async () => {
      mockBackend()
      sdk.findByID.mockResolvedValue({ id: 28, shape })

      expect((await api.getRegion('belgium', LOCALE)).shape).toEqual(shape)
      expect(sdk.findByID).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'regions', id: 28, select: { shape: true } }),
      )
    })

    it('leaves a place SahajCloud holds no shape for, or whose read fails, without one', async () => {
      mockBackend()
      sdk.findByID.mockResolvedValue({ id: 28 })
      expect((await api.getRegion('belgium', LOCALE)).shape).toBeNull()

      queryClient.clear()
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

      sdk.findByID.mockRejectedValue(new Error('down'))
      expect((await api.getRegion('belgium', LOCALE)).shape).toBeNull()
      // Reported, since nothing else on the page says the outline is gone.
      expect(logged).toHaveBeenCalled()
      logged.mockRestore()
    })

    it('lists a state’s classes without waiting for its shape, which it has started to read', async () => {
      const flanders = { id: 30, slug: 'flanders', level: 'region', name: 'Flanders', parent: 28 }
      const nodes = tree.map((node) => (node.id === 473 ? { ...node, parent: 30 } : node))

      mockBackend(countryFeed, [...nodes, flanders])
      sdk.findByID.mockReturnValue(new Promise(() => {}))

      const region = await api.getRegion('flanders', LOCALE)

      expect(region.subregions).toHaveLength(1)
      expect(sdk.findByID).toHaveBeenCalledWith(expect.objectContaining({ id: 30 }))
    })

    it('waits for the shape of a state with no located class, which its page fits', async () => {
      const flanders = { id: 30, slug: 'flanders', level: 'region', name: 'Flanders', parent: 28 }

      mockBackend(countryFeed, [...tree, flanders])
      sdk.findByID.mockResolvedValue({ id: 30, shape })

      expect((await api.getRegion('flanders', LOCALE)).shape).toEqual(shape)
    })

    it('reads none for a city', async () => {
      mockBackend()

      expect((await api.getRegion('brussels', LOCALE)).shape).toBeNull()
      expect(sdk.findByID).not.toHaveBeenCalled()
    })
  })

  it('throws when the slug is not in the region tree', async () => {
    mockBackend()

    await expect(api.getRegion('atlantis', LOCALE)).rejects.toThrow('Region not found')
  })

  it('resolves a region with no events into an empty one, rather than 404ing', async () => {
    // This used to throw, so the boundary rendered an error page.
    // No button there could help: a retry fails the same way, and an empty region is not a wrong turn.
    // The view renders `EmptyEventList` from this shape instead. See issue #89.
    const empty = [
      {
        id: 7,
        slug: 'empty-land',
        level: 'country',
        name: 'Emptyland',
        parent: null,
        webPath: '/empty-land',
      },
    ]

    mockBackend([], empty)

    const region = await api.getRegion('empty-land', LOCALE)

    expect(region.eventCount).toBe(0)
    expect(region.events).toEqual([])
    expect(region.onlineEvents).toEqual([])
    expect(region.subregions).toEqual([])
    // No located events means nothing to frame.
    // The map controller reads both null values and clears its boundary, instead of fitting a zero-area bbox.
    expect(region.bounds).toBeNull()
    expect(region.center).toBeNull()
  })

  it('renders an online-only region (rolls up, does NOT 404)', async () => {
    const onlineTree = [
      {
        id: 5,
        slug: 'onlyonline',
        level: 'country',
        name: 'OnlyOnline',
        parent: null,
        webPath: '/onlyonline',
      },
    ]
    const onlineFeed = [
      feature({ id: 20, regionId: 5, slug: 'onlyonline', eventType: 'online', next: '2026-09-01' }),
    ]

    mockBackend(onlineFeed, onlineTree)

    const region = await api.getRegion('onlyonline', LOCALE)

    // Online events count toward `eventCount`, so the subtree is not "empty." It renders.
    expect(region.eventCount).toBe(1)
    expect(region.events).toHaveLength(0)
    expect(region.onlineEvents.map((event) => event.id)).toEqual([20])
  })

  it('splits a leaf city into located events and an online roll-up', async () => {
    const city = {
      id: 470,
      slug: 'brussels',
      level: 'city',
      name: 'Brussels',
      subtitle: 'Capital',
      parent: 28,
      webPath: '/belgium/brussels',
      webUrl: 'https://atlas.example/belgium/brussels',
    }
    const leafFeed = [
      feature({ id: 10, regionId: 470, slug: 'brussels', coordinates: [4.35, 50.85] }),
      feature({ id: 11, regionId: 470, slug: 'brussels', eventType: 'online' }),
    ]

    mockBackend(leafFeed, [city])

    const region = await api.getRegion('brussels', LOCALE)

    expect(region.level).toBe('city')
    expect(region.subregions).toHaveLength(0)
    // The located event stays in `events`, in feed order, nested under the city path.
    expect(region.events.map((event) => event.id)).toEqual([10])
    expect(region.events[0]).toMatchObject({ eventType: 'offline', path: '/belgium/brussels/10' })
    // The title rides on the feed's own feature.
    expect(region.events[0].title).toBe('Event 10')
    // The online event rolls up instead of interleaving with the located events.
    expect(region.onlineEvents.map((event) => event.id)).toEqual([11])
    expect(region.onlineEvents[0].eventType).toBe('online')
  })

  // A region list has no ranking of its own, so moving unverified listings to the end
  // costs nothing and the feed order inside each group survives. The ids are
  // deliberately out of order: an assertion on a sorted-looking list could not tell a
  // stable partition from a sort by id.
  it('lists a leaf city verified-first, feed order preserved inside each group', async () => {
    const city = {
      id: 470,
      slug: 'brussels',
      level: 'city',
      name: 'Brussels',
      parent: 28,
      webPath: '/belgium/brussels',
    }
    const leafFeed = [
      feature({ id: 30, regionId: 470, slug: 'brussels', coordinates: [4.35, 50.85] }),
      feature({
        id: 12,
        regionId: 470,
        slug: 'brussels',
        coordinates: [4.36, 50.86],
        verificationStage: 'unverified',
      }),
      feature({ id: 21, regionId: 470, slug: 'brussels', coordinates: [4.37, 50.87] }),
      feature({
        id: 5,
        regionId: 470,
        slug: 'brussels',
        coordinates: [4.38, 50.88],
        verificationStage: 'unverified',
      }),
    ]

    mockBackend(leafFeed, [city])

    const region = await api.getRegion('brussels', LOCALE)

    expect(region.events.map((event) => event.id)).toEqual([30, 21, 12, 5])
  })

  describe('searchedRegionRoute (a searched place SahajCloud holds as a region)', () => {
    // Ghent holds one online class and nothing located. Brussels carries no id.
    const ids: Record<string, string> = {
      belgium: 'id-be',
      antwerpen: 'id-antwerp',
      ghent: 'id-ghent',
    }
    const located = tree.map((node) => ({ ...node, mapboxId: ids[node.slug] ?? null }))
    // Through the real reads, so the tree's parse is shown to keep `mapboxId`.
    const match = async (candidates: string[], filters?: EventFilters) => {
      mockBackend(countryFeed, located)
      const [regions, geojson] = await Promise.all([
        queryClient.fetchQuery(regionsQuery('fr')),
        queryClient.fetchQuery(geojsonQuery('fr')),
      ])

      return searchedRegionRoute(regions, geojson, candidates, filters)
    }
    const route = async (candidates: string[], filters?: EventFilters) =>
      (await match(candidates, filters))?.route

    it('opens the first region holding one of the ids', async () => {
      expect(await route(['id-antwerp'])).toBe('/belgium/antwerpen')
      expect(await route(['id-be', 'id-antwerp'])).toBe('/belgium')
      expect(await route(['id-unknown', 'id-antwerp'])).toBe('/belgium/antwerpen')
      expect(await route(['id-unknown'])).toBeUndefined()
    })

    it('passes over a region holding no class that passes the filters', async () => {
      const offline = { ...DEFAULT_FILTERS, format: 'offline' } as const

      // Ghent's online class counts: its page would list it.
      expect(await route(['id-ghent'])).toBe('/belgium/ghent')
      expect(await route(['id-ghent'], offline)).toBeUndefined()
      // An empty pick still opens the town around it.
      expect(await route(['id-ghent', 'id-antwerp'], offline)).toBe('/belgium/antwerpen')
    })

    // Without this, the field cannot tell a pick of this very page from one that only climbed to
    // it, and the second answers with no navigation at all.
    it('names the id that matched, never the one asked for first', async () => {
      expect(await match(['id-antwerp'])).toEqual({
        id: 'id-antwerp',
        route: '/belgium/antwerpen',
      })
      expect(await match(['id-unknown', 'id-antwerp'])).toEqual({
        id: 'id-antwerp',
        route: '/belgium/antwerpen',
      })
    })

    it('searches instead while either cache is cold', () => {
      expect(searchedRegionRoute(undefined, undefined, ['id-antwerp'])).toBeUndefined()
    })
  })
})

describe('getClient (the widget bootstrap record)', () => {
  // ⚠ The record is cached per API key for the whole session (`clientQuery`), so nothing it
  // carries may depend on the request's locale. A region's `webUrl` does
  // (sydevs/SahajCloud#1391), and the home region's canonical comes off the locale-keyed tree
  // instead (#694).
  it('populates the home region without its webUrl', async () => {
    sdk.request.mockResolvedValue(jsonResponse({ user: { id: 1, title: 'We Meditate' } }))

    await api.getClient()

    const [options] = sdk.request.mock.calls[0] as [
      { args: { populate: { regions: Record<string, unknown> } } },
    ]

    expect(options.args.populate.regions).toEqual({
      slug: true,
      name: true,
      level: true,
      webPath: true,
    })
  })
})

describe('getEvent', () => {
  // `getEvent` resolves image URLs at the boundary.
  // SahajCloud serves a relative `url` in dev, so the fetcher prefixes it with the origin.
  // A null `url`, meaning a file-less image, stays null, so the UI can skip it.
  // The boundary never drops images.
  const rawEvent = {
    id: 13,
    title: 'Voronezh Class',
    eventType: 'offline',
    languages: ['ru'],
    registrationMode: 'sahaj-atlas',
    region: { id: 5, slug: 'voronezh', level: 'city' },
    images: [
      { id: 2, filename: 'pic.jpg', url: '/api/images/file/pic.jpg', alt: 'Hall' },
      { id: 3, url: null, alt: 'no file' },
    ],
  }

  // i18next says `fr` throughout, so a read leaving its locale to `applyRequestContext` sends
  // `fr` here and this case goes red — #694 on the single-event key rather than the tree's.
  it("names the key's locale on the detail request, not the active language", async () => {
    sdk.findByID.mockResolvedValue(rawEvent)

    await api.getEvent(13, 'de')

    expect(sdk.findByID).toHaveBeenCalledWith(expect.objectContaining({ locale: 'de' }))
  })

  it('resolves relative image URLs against the origin, leaving null urls null', async () => {
    // `findByID` returns the document directly, with no axios `.data` envelope.
    sdk.findByID.mockResolvedValue(rawEvent)

    const event = await api.getEvent(13, LOCALE)

    // This is absolute after resolution, with no coupling to a specific origin.
    // The dev `.env.local` file and the CI `.env` file set different SahajCloud URLs.
    expect(event.images[0].url).toMatch(/^https?:\/\/.*\/api\/images\/file\/pic\.jpg$/)
    // Null stays null, so the UI can skip it. The boundary maps values, it does not filter them.
    expect(event.images[1].url).toBeNull()
    expect(event.images).toHaveLength(2)

    const [options] = sdk.findByID.mock.calls[0] as [{ select: Record<string, unknown> }]

    // The gallery reserves each tile's box from these, so the read must ask for them.
    expect(options).toMatchObject({
      populate: { images: { width: true, height: true } },
    })

    // The badge reads the stage off this document. Same `confidenceScore` rule as the feed.
    expect(options.select.verificationStage).toBe(true)
    expect(options.select).not.toHaveProperty('confidenceScore')
  })

  const node = (id: number, level: string, parent: number | null, name: string) => ({
    id,
    slug: name.toLowerCase(),
    level,
    name,
    parent,
  })

  it('names the regions above the class from the region tree, nearest first', async () => {
    sdk.findByID.mockResolvedValue(rawEvent)
    queryClient.setQueryData(regionsQuery('fr').queryKey, [
      node(1, 'country', null, 'Russia'),
      node(4, 'region', 1, 'Voronezh Oblast'),
      node(5, 'city', 4, 'Voronezh'),
    ])

    const { ancestry } = await api.getEvent(13, LOCALE)

    expect(ancestry?.map(({ id, level, name }) => [id, level, name])).toEqual([
      [5, 'city', 'Voronezh'],
      [4, 'region', 'Voronezh Oblast'],
      [1, 'country', 'Russia'],
    ])
  })

  it('still reads the class when the region tree cannot be read', async () => {
    sdk.findByID.mockResolvedValue(rawEvent)
    sdk.find.mockRejectedValue(new Error('regions down'))

    const event = await api.getEvent(13, LOCALE)

    expect(event.title).toBe('Voronezh Class')
    expect(event.ancestry).toBeUndefined()
  })
})

describe('getEvent — the mailing-list flag', () => {
  // `offersMailingList` is a virtual field SahajCloud resolves on a single-event read only, so
  // this `select` is the one place the registration opt-in can learn it.
  it('selects offersMailingList and keeps it through the parse', async () => {
    sdk.findByID.mockResolvedValue({
      id: 13,
      title: 'Voronezh Class',
      eventType: 'offline',
      languages: ['ru'],
      registrationMode: 'sahaj-atlas',
      region: { id: 5, slug: 'voronezh', level: 'city' },
      offersMailingList: true,
    })

    const event = await api.getEvent(13, LOCALE)
    const [options] = sdk.findByID.mock.calls[0] as [{ select: Record<string, unknown> }]

    expect(options.select.offersMailingList).toBe(true)
    expect(event.offersMailingList).toBe(true)
  })
})

describe('shapeEventDoc', () => {
  const parse = (overrides: Record<string, unknown> = {}) =>
    EventDocSchema.parse({
      id: 13,
      title: 'Voronezh Class',
      eventType: 'offline',
      languages: ['ru'],
      registrationMode: 'sahaj-atlas',
      region: { id: 5, slug: 'voronezh', level: 'city' },
      ...overrides,
    })

  it('derives path from a safe site-relative webPath', () => {
    expect(shapeEventDoc(parse({ webPath: '/russia/voronezh/13' }), undefined).path).toBe(
      '/russia/voronezh/13',
    )
  })

  it('falls back to /:id when webPath is missing or unsafe', () => {
    expect(shapeEventDoc(parse(), undefined).path).toBe('/13')
    expect(shapeEventDoc(parse({ webPath: 'https://evil.example' }), undefined).path).toBe('/13')
  })

  it('resolves relative image urls at the boundary, leaving null urls null', () => {
    const shaped = shapeEventDoc(
      parse({
        images: [
          { id: 2, filename: 'pic.jpg', url: '/api/images/file/pic.jpg', alt: 'Hall' },
          { id: 3, url: null, alt: 'no file' },
        ],
      }),
      undefined,
    )

    expect(shaped.images[0].url).toMatch(/^https?:\/\/.*\/api\/images\/file\/pic\.jpg$/)
    expect(shaped.images[1].url).toBeNull()
  })
})

describe('eventsQuery (the results-list query contract)', () => {
  const key = (latitude: number, longitude: number) =>
    eventsQuery(latitude, longitude, DEFAULT_FILTERS, 'en').queryKey

  it('quantizes the centre to 2dp, so small map moves do not refetch', () => {
    // This rounding is also the reveal's notion of "the same search."
    // `revealKey` builds itself FROM this key. See `lib/shape/reveal`.
    // So this rounding is the single definition of "the same search."
    // Retuning the precision here retunes both, which is the point of not duplicating it.
    expect(key(51.5072, -0.1276)).toEqual(key(51.5074, -0.1277))
  })

  it('separates genuinely different centres', () => {
    expect(key(51.5072, -0.1276)).not.toEqual(key(48.8566, 2.3522))
  })

  it('omits the sort — it reorders the fetched list rather than refetching', () => {
    expect(key(51.5072, -0.1276)).not.toContain('soonest')
  })
})

describe('translationsQuery', () => {
  it("mounts the locale's screen-reader strings on SahajCloud's bundle", async () => {
    sdk.findGlobal.mockResolvedValue({ id: 1, calendar: { title: 'Kalender' } })

    const bundle = await queryClient.fetchQuery(translationsQuery('de'))

    expect(bundle.calendar).toEqual({ title: 'Kalender', a11y: de.calendar })
    expect(bundle.share).toEqual({ a11y: de.share })
  })
})
