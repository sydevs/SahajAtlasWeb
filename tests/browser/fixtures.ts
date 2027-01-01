import type { BrowserContext, Page, Request, Route } from '@playwright/test'
import type { Json } from '../../src/mocks/sahajcloud'

import { test as base, expect } from '@playwright/test'

import { CHALLENGE_PAGE, CHALLENGE_PATH } from '../../src/mocks/challenge-page'
import { answerSahajCloud } from '../../src/mocks/sahajcloud'
import { routeToParam } from '../../src/lib/shape/routing'

import { LANE_API_ORIGIN, LANE_PORT } from './lane.mjs'

/** The review server's origin. Everything else a page asks for is answered here or fails. */
export const LANE_ORIGIN = `http://localhost:${LANE_PORT}`

/** The element on every host page. Locators pierce its open shadow root, so specs scope to it. */
export const widget = (page: Page) => page.locator('sahaj-atlas')

/** The widget's route, off the host page's own URL — `null` when the widget has none there. */
export const atlasRoute = (page: Page) => new URL(page.url()).searchParams.get('atlas')

/**
 * One of the review server's host pages (`scripts/serve-embed-review.mjs`), at a route. Encoded
 * through the app's own `routeToParam`, so a route carrying its own query reaches the widget as
 * the address a real host page would carry rather than as a second top-level parameter.
 */
export const hostPage = (name: string, route?: string) =>
  `/__review/${name}${route ? `?atlas=${routeToParam(route)}` : ''}`

/**
 * Serves the host page with `extra` on its loader's script URL, which the fixture pages cannot.
 * The page is rewritten rather than the request, because the loader reads its configuration off
 * the script element's own `src`.
 */
export const withScriptParams = (
  page: Page,
  extra: string,
  host = /\/__review\/full-map\.html/,
  lang?: string,
) =>
  page.route(host, async (route) => {
    const response = await route.fetch()
    let body = (await response.text()).replace('/auto.js?', `/auto.js?${extra}&`)

    if (lang) body = body.replace('<html lang="en">', `<html lang="${lang}">`)

    await route.fulfill({ response, body })
  })

/**
 * Fills a snapshot string the way i18next does for this widget (`%{name}`), so a spec reads the
 * copy the fixtures serve rather than restating it.
 */
export const copy = (text: string, values: Record<string, string> = {}) =>
  text.replace(/%\{(\w+)\}/g, (_, name: string) => values[name] ?? '')

/** The mapbox-gl library chunk, which only an interface that draws a map has any use for. */
export const MAPBOX_CHUNK = /\/assets\/mapbox-gl-[\w-]+\.js$/

/**
 * Holds SahajCloud reads until released, so a spec can measure the loading state — every read by
 * default, or just the ones `api` matches — and, for the boot panel, the interface's own code too,
 * so what is on screen is the panel that stands in before it arrives.
 */
export async function hold(
  page: Page,
  { boot = false, api = `${LANE_API_ORIGIN}/**` as string | RegExp },
) {
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const wait = async (route: Route) => {
    await gate
    await route.fallback()
  }

  await page.context().route(api, wait)
  if (boot) await page.context().route(/\/assets\/FullInterface-[\w-]+\.js$/, wait)

  return release
}

/** How long the page must go with nothing in flight before a spec may say a request never came. */
const QUIET_MS = 500

/**
 * Resolves once the widget has rendered for real — `AppShell` reports the embed to SahajCloud
 * only after its first genuine render — and the network has then gone quiet, so a request a spec
 * says never happens has had every chance to. Register it before navigating.
 *
 * ⚠ **The report alone orders nothing.** An effect's lazy import can leave after it, and did
 * (the mapbox-gl chunk, up to 116 ms later). Nor is `waitForLoadState('networkidle')` the
 * barrier: Playwright fires it once per navigation and never re-arms it, so when it fired before
 * the report it resolves at once.
 */
export const rendered = async (page: Page) => {
  const inflight = new Set<Request>()
  let lastActivity = Date.now()
  const started = (request: Request) => {
    inflight.add(request)
    lastActivity = Date.now()
  }
  const ended = (request: Request) => {
    inflight.delete(request)
    lastActivity = Date.now()
  }

  page.on('request', started)
  page.on('requestfinished', ended)
  page.on('requestfailed', ended)

  await page.waitForRequest((request) =>
    request.url().startsWith(`${LANE_API_ORIGIN}/api/clients/report`),
  )
  await expect
    .poll(() => inflight.size === 0 && Date.now() - lastActivity >= QUIET_MS, {
      message: 'the network went quiet after the first render',
    })
    .toBe(true)
}

const json = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  // An answer to a cross-origin `fetch` needs this, or the browser drops it as a CORS failure,
  // which reads exactly like a refused key. Playwright answers the preflight itself.
  headers: { 'access-control-allow-origin': '*' },
  body: JSON.stringify(body),
})

/** A 1×1 PNG, for every image the event fixtures name. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

/**
 * The smallest style the widget's map can load: a background, no sources, and a glyph URL for
 * the cluster counts. The app adds its own source and registers its own marker images, so
 * nothing here stands in for anything a spec asserts on.
 */
/**
 * One address suggestion, for the add-a-class flow's place field. Shaped as the Geocoding v6
 * `forward` response `@mapbox/search-js-core` parses, so a pick reaches `featureToPlace` as a
 * real one would.
 */
const GEOCODE_ADDRESS = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'dXJuOm1ieGFkcjoxMjM0',
      geometry: { type: 'Point', coordinates: [-0.1515, 51.4452] },
      properties: {
        mapbox_id: 'dXJuOm1ieGFkcjoxMjM0',
        feature_type: 'address',
        name: '17 Ramsden Road',
        full_address: '17 Ramsden Road, London SW12 8QX, United Kingdom',
        coordinates: { longitude: -0.1515, latitude: 51.4452 },
        context: {
          postcode: { name: 'SW12 8QX' },
          place: { mapbox_id: 'dXJuOm1ieHBsYzpBUVRC', name: 'London' },
          region: { mapbox_id: 'dXJuOm1ieHBsYzpBVFk=', region_code_full: 'GB-ENG' },
          country: { mapbox_id: 'dXJuOm1ieHBsYzpJdTA', country_code: 'GB' },
        },
      },
    },
  ],
}

/**
 * One Search Box POI suggestion, for the buildings the venue field offers beside the addresses.
 * Shaped as the `suggest` response `SearchBoxCore` parses — `name` and `place_formatted` are what
 * the geocoder's list draws, `full_address` is what the first storable lookup below is run on.
 */
const SEARCHBOX_BUILDING = {
  suggestions: [
    {
      name: 'Balham Library',
      place_formatted: 'London SW12 9BS, United Kingdom',
      // ⚠ Measured 2026-12-15 (#696): Mapbox answers this library's `address` with its own name,
      // so `full_address` names no street either and `context.street` is the only street there is.
      full_address: 'Balham Library Hall, London SW12 9BS, United Kingdom',
      address: 'Balham Library Hall',
      mapbox_id: 'dXJuOm1ieHBvaTpiYWxoYW0tbGlicmFyeQ',
      feature_type: 'poi',
      context: {
        postcode: { id: 'dXJuOm1ieHBsYzpQQw', name: 'SW12 9BS' },
        street: { id: 'dXJuOm1ieHN0cjpSZA', name: 'Ramsden Rd' },
        place: { id: 'dXJuOm1ieHBsYzpBUVRC', name: 'London' },
      },
    },
  ],
}

/**
 * The storable street that building resolves to, Geocoding knowing no numbered address for it.
 * Deliberately a different street from `GEOCODE_ADDRESS`, so a scenario can tell the building's
 * own lookup from the address search's.
 */
const GEOCODE_STREET = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'dXJuOm1ieHN0cjo5OTk5',
      geometry: { type: 'Point', coordinates: [-0.1521, 51.4448] },
      properties: {
        mapbox_id: 'dXJuOm1ieHN0cjo5OTk5',
        feature_type: 'street',
        name: 'Ramsden Road',
        full_address: 'Ramsden Road, London SW12, United Kingdom',
        coordinates: { longitude: -0.1521, latitude: 51.4448 },
        context: {
          postcode: { name: 'SW12' },
          place: { mapbox_id: 'dXJuOm1ieHBsYzpBUVRC', name: 'London' },
          region: { mapbox_id: 'dXJuOm1ieHBsYzpBVFk=', region_code_full: 'GB-ENG' },
          country: { mapbox_id: 'dXJuOm1ieHBsYzpJdTA', country_code: 'GB' },
        },
      },
    },
  ],
}

const MAP_STYLE = {
  version: 8,
  name: 'Browser lane',
  sources: {},
  glyphs: 'mapbox://fonts/sydevadmin/{fontstack}/{range}.pbf',
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#dfe9ec' } }],
}

/**
 * The free tileset the focus layers read a country's border from (`Mapbox/layers.ts`). mapbox-gl
 * resolves it to this TileJSON and then to its tiles, so the lane answers both. The tiles are
 * empty: no scenario asserts the border, and a fixture holding real geometry would be the
 * basemap's job.
 */
const COUNTRY_TILESET_PATH = '/v4/mapbox.country-boundaries-v1'

const COUNTRY_TILEJSON = {
  tilejson: '2.2.0',
  tiles: [`https://api.mapbox.com${COUNTRY_TILESET_PATH}/{z}/{x}/{y}.vector.pbf`],
  minzoom: 0,
  maxzoom: 6,
  vector_layers: [{ id: 'country_boundaries', fields: {} }],
}

type Fulfilment = Parameters<Route['fulfill']>[0]

/** The fixture answering one request, or `undefined` to leave it to the catch-all. */
type Answer = (
  url: URL,
  request: Request,
) => Promise<Fulfilment | undefined> | Fulfilment | undefined

const answerSahajCloudRoute: Answer = async (url, request) => {
  if (url.pathname === CHALLENGE_PATH) return { contentType: 'text/html', body: CHALLENGE_PAGE }
  if (url.pathname.startsWith('/api/images/file/')) return { contentType: 'image/png', body: PIXEL }

  const answer = answerSahajCloud({
    method: request.method(),
    url,
    authorization: await request.headerValue('authorization'),
  })

  return answer && json(answer.json, answer.status)
}

const answerMapbox: Answer = (url) => {
  if (url.hostname === 'events.mapbox.com') return { status: 204 }
  // The place-search element posts its own telemetry here, not to `events.mapbox.com`.
  if (url.pathname.startsWith('/events/v2')) return { status: 204 }
  if (url.hostname !== 'api.mapbox.com') return undefined
  if (url.pathname.startsWith('/styles/v1/')) return json(MAP_STYLE)
  // An empty protobuf is a valid glyph range with no glyphs in it: counts render blank, and
  // nothing in the lane reads them off the canvas.
  if (url.pathname.startsWith('/fonts/v1/')) {
    return { contentType: 'application/x-protobuf', body: Buffer.alloc(0) }
  }
  if (url.pathname === `${COUNTRY_TILESET_PATH}.json`) return json(COUNTRY_TILEJSON)
  // An empty protobuf is a valid vector tile holding no layer, so the focus layers draw nothing.
  if (url.pathname.startsWith(`${COUNTRY_TILESET_PATH}/`)) {
    return {
      contentType: 'application/x-protobuf',
      headers: { 'access-control-allow-origin': '*' },
      body: Buffer.alloc(0),
    }
  }
  if (url.pathname.startsWith('/map-sessions/v1')) return json({})
  // ⚠ No retrieve answer, deliberately: nothing may store what Search Box returns (#634), so a
  // retrieve request is a defect, and the lane's guard fails the scenario that made one.
  if (url.pathname.startsWith('/search/searchbox/v1/suggest')) return json(SEARCHBOX_BUILDING)
  // A picked building is looked up twice: by its own address text, which names the building and
  // so answers nothing, then by the street Mapbox says it stands on. `types` tells the second
  // from the typed address search, since both carry the street's name in the query.
  if (url.pathname.startsWith('/search/geocode/v6/')) {
    if (url.searchParams.get('types') === 'street') return json(GEOCODE_STREET)
    if (url.searchParams.get('q')?.includes('Balham Library Hall')) {
      return json({ type: 'FeatureCollection', features: [] })
    }

    return json(GEOCODE_ADDRESS)
  }

  return undefined
}

const named = (request: Request) => `${request.method()} ${request.url()}`

/**
 * Collects what teardown fails the test on, and hands back the only way to answer a request —
 * so nothing a fixture answered can also be reported as unanswered.
 */
const laneGuards = (context: BrowserContext) => {
  const unrouted: string[] = []
  const crashes: string[] = []
  const answered = new WeakSet<Request>()

  context.on('weberror', (error) => crashes.push(String(error.error())))

  // A request that never reached a handler — one that bypassed interception — cannot resolve
  // a host under `--host-resolver-rules`, so it fails, and lands here. Aborted is a cancelled
  // request (a navigation, the page closing), not an unanswered one.
  context.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? ''
    const external = /^https?:/.test(request.url()) && !request.url().startsWith(LANE_ORIGIN)

    if (external && !answered.has(request) && !/BLOCKED_BY_CLIENT|ABORTED/.test(failure)) {
      unrouted.push(`${named(request)} (${failure})`)
    }
  })

  // ⚠ **`context.route` never sees a WebSocket**, and a refused one fires no
  // `requestfailed`. The review server speaks none, so every socket is one no fixture
  // answers. The page's `websocket` event reports a dedicated Worker's socket too, which
  // `routeWebSocket` (it patches the page's `WebSocket`) never sees.
  const watchSockets = (page: Page) =>
    page.on('websocket', (socket) => unrouted.push(`WebSocket ${socket.url()}`))

  context.pages().forEach(watchSockets)
  context.on('page', watchSockets)

  const routeTo = (answer: Answer) => async (route: Route) => {
    const request = route.request()
    const response = await answer(new URL(request.url()), request)

    if (!response) return route.fallback()

    answered.add(request)
    await route.fulfill(response)
  }

  return { crashes, routeTo, unrouted }
}

export type Lane = {
  /** Answers one SahajCloud API path from `response` for the rest of the test. */
  answerSahajCloud: (path: string, response: { status: number; json: Json }) => Promise<void>
}

export const test = base.extend<{ lane: Lane }>({
  // ⚠ **Auto, so no spec can forget it.** Every request leaving the review server's origin is
  // answered from a fixture or aborted, and a test that made one no fixture answered FAILS at
  // teardown, naming it. A widget that starts reaching for a new host fails here rather than
  // quietly passing on whatever that host happened to answer.
  lane: [
    async ({ context }, use) => {
      const { crashes, routeTo, unrouted } = laneGuards(context)

      // ⚠ **Playwright tries the NEWEST matching route first**, so the catch-all is registered
      // first and only sees what every later handler falls back on.
      await context.route(
        (url) => url.origin !== LANE_ORIGIN,
        async (route) => {
          unrouted.push(named(route.request()))
          await route.abort('blockedbyclient')
        },
      )
      await context.route(/^https:\/\/[a-z]+\.mapbox\.com\//, routeTo(answerMapbox))
      await context.route(`${LANE_API_ORIGIN}/**`, routeTo(answerSahajCloudRoute))

      await use({
        answerSahajCloud: async (path, response) => {
          await context.route(
            // A predicate rather than a glob: a glob must match the query string too, and every
            // SahajCloud request carries `?locale=`.
            (url) => url.origin === LANE_API_ORIGIN && url.pathname === `/api${path}`,
            routeTo(() => json(response.json, response.status)),
          )
        },
      })

      expect(unrouted, 'requests no fixture answered').toEqual([])
      expect(crashes, 'uncaught errors in the page').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
