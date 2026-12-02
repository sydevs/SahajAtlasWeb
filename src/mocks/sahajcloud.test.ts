import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { SAHAJCLOUD_API_KEY, SAHAJCLOUD_EVENT, answerSahajCloud, sahajCloud } from './sahajcloud'
import { demo } from './sahajcloud-demo'
import { mockEventImages } from './events'

import atlasAuth from '@/config/api/auth'
import api, { eventTitlesQuery } from '@/config/api/fetch'
import mutate, { RegistrationRefusedError } from '@/config/api/mutate'
import { queryClient } from '@/config/query-client'
import { DECLARED_ENGLISH as translations } from '@/config/translations'

// The browser lane answers SahajCloud from `sahajcloud.ts`, and a fixture the app cannot parse would
// fail there as a blank widget, minutes into a CI run. So this runs every fixture through the
// REAL fetchers and their zod parses — the real SDK too, composing the real URLs — with only the
// network swapped for `answerSahajCloud`, the router the lane itself serves. Ladle's bigger demo
// atlas (`sahajcloud-demo.ts`) goes through the same router, so it is read the same way, below.
//
// i18n is the one module stubbed, as `fetch.test.ts` stubs it: booting it would reach for a
// browser this lane does not have.
vi.mock('@/config/i18n', () => ({ default: { resolvedLanguage: 'en' } }))

/** Every request the fetchers made, so a fixture answered by the router is provably the one read. */
const requests: string[] = []

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const serve =
  (fixtures: typeof sahajCloud) => async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    const answer = answerSahajCloud(
      { method, url, authorization: new Headers(init?.headers).get('authorization') },
      fixtures,
    )

    requests.push(`${method} ${url.pathname}`)

    if (!answer) throw new Error(`no SahajCloud fixture answers ${method} ${url.pathname}`)

    return json(answer.json, answer.status)
  }

const serveSahajCloud = serve(sahajCloud)

beforeAll(() => {
  vi.stubGlobal('fetch', serveSahajCloud)
})

afterAll(() => {
  vi.unstubAllGlobals()
  atlasAuth.apiKey = null
})

beforeEach(() => {
  requests.length = 0
  queryClient.clear()
  atlasAuth.apiKey = SAHAJCLOUD_API_KEY
})

describe('SahajCloud fixtures, read through the fetchers', () => {
  it('authenticates the lane key as its client, and nobody else', async () => {
    expect((await api.getClient()).clientId).toBe('browser-lane')

    atlasAuth.apiKey = 'some-other-key'

    // `{ user: null }` is how Payload answers a key it does not know, and the fetcher turns it
    // into the configuration error the widget renders.
    await expect(api.getClient()).rejects.toThrow(/Not authenticated/)
  })

  it('serves the atlas config, offering English only', async () => {
    expect(await api.getAtlasConfig()).toEqual({ availableLocales: ['en'], reportIssueForm: null })
  })

  it('serves the committed English snapshot as the translations global, metadata stripped', async () => {
    expect(await api.getTranslations('en')).toEqual(translations)
  })

  it('serves the region tree, the feed and the titles sliver', async () => {
    const regions = await api.getRegions()
    const feed = await api.getGeojson()
    const titles = await eventTitlesQuery('en').queryFn()

    expect(regions).toHaveLength((sahajCloud.regions as { docs: unknown[] }).docs.length)
    expect(feed.features).toHaveLength((sahajCloud.feed as { features: unknown[] }).features.length)
    expect([...titles.keys()].sort()).toEqual(feed.features.map((f) => f.properties.id).sort())
    expect(requests).toEqual(['GET /api/regions', 'GET /api/events/geojson', 'GET /api/events'])
  })

  it('serves a full event document for every class in the feed', async () => {
    const feed = await api.getGeojson()

    for (const { properties } of feed.features) {
      expect((await api.getEvent(properties.id)).webPath).toBe(properties.webPath)
    }
  })

  // The browser lane clicks this path, so it must exist in the tree and the feed together: a
  // fixture edit that orphans a region or moves the class breaks it HERE, in seconds.
  it('nests the event the lane opens under a country, a region and a city', async () => {
    const [country] = await api.getCountries()
    const region = await api.getRegion(country.slug)
    const area = await api.getRegion(region.subregions[0].slug)
    const city = await api.getRegion(area.subregions[0].slug)

    expect([country, region.subregions[0], area.subregions[0]].map((node) => node.path)).toEqual([
      '/gb',
      '/gb/cambridgeshire',
      '/gb/cambridgeshire/cambridge',
    ])
    expect(city.events.map(({ id, title, path }) => ({ id, title, path }))).toEqual([
      SAHAJCLOUD_EVENT,
    ])
  })

  it('accepts a registration and an embed report with the envelopes the mutations parse', async () => {
    const registration = {
      name: 'Ada Lovelace',
      email: 'ada@example.org',
      startingAt: new Date('2026-01-02T09:30:00Z'),
    }

    await expect(
      mutate.createRegistration(SAHAJCLOUD_EVENT.id, registration, 'token'),
    ).resolves.toEqual({
      doc: expect.objectContaining({ id: expect.any(Number) }),
    })
    await expect(
      mutate.reportEmbed({} as Parameters<typeof mutate.reportEmbed>[0]),
    ).resolves.toEqual({ ok: true })
  })

  // The lane's failure scenario fulfils this body with a 500. It must stay an uncoded failure,
  // or the form would show a refusal's copy rather than the generic failure the spec asserts.
  it('keeps the server error uncoded, so the form treats it as a failure, not a refusal', async () => {
    vi.stubGlobal('fetch', async () => json(sahajCloud.serverError, 500))

    try {
      const sent = mutate.createRegistration(
        SAHAJCLOUD_EVENT.id,
        { name: 'Ada Lovelace', email: 'ada@example.org', startingAt: new Date() },
        'token',
      )

      await expect(sent).rejects.toMatchObject({ status: 500 })
      await expect(sent).rejects.not.toBeInstanceOf(RegistrationRefusedError)
    } finally {
      vi.stubGlobal('fetch', serveSahajCloud)
    }
  })
})
// Ladle's interactive widget reads this atlas, and a class the app cannot parse would blank it
// with no spec to say why.
describe('the demo atlas, read through the fetchers', () => {
  beforeAll(() => {
    vi.stubGlobal('fetch', serve(demo))
  })

  afterAll(() => {
    vi.stubGlobal('fetch', serveSahajCloud)
  })

  it('lists enough countries to scroll, each with classes and a flag', async () => {
    const countries = await api.getCountries()

    expect(countries.length).toBeGreaterThanOrEqual(25)
    for (const country of countries) {
      expect(country.eventCount).toBeGreaterThan(0)
      expect(country.countryCode).toMatch(/^[A-Z]{2}$/)
    }
  })

  it('gives the United Kingdom a long list of regions, and Cambridge a long list of classes', async () => {
    expect((await api.getRegion('gb')).subregions.length).toBeGreaterThanOrEqual(10)
    expect((await api.getRegion('cambridge')).events.length).toBeGreaterThanOrEqual(12)
  })

  it("sets no brand colours on its client, so Ladle's Brand palette preset alone themes the widget", async () => {
    const { color1, color2, color3 } = await api.getClient()

    expect([color1, color2, color3]).toEqual([null, null, null])
  })

  it('keeps every slug unique, since a region is looked up by its slug', () => {
    const slugs = (demo.regions as { docs: { slug: string }[] }).docs.map(({ slug }) => slug)

    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('serves a full event document, with pictures a story can load, for every class', async () => {
    const feed = await api.getGeojson()

    for (const { properties } of feed.features) {
      const event = await api.getEvent(properties.id)

      expect(event.webPath).toBe(properties.webPath)
      expect(event.images.map(({ url }) => url)).toEqual(mockEventImages.map(({ url }) => url))
    }
  })
})
