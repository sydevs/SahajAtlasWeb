import type { Locator, Page, Route } from '@playwright/test'

import { DateTime } from 'luxon'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'
import { SAHAJCLOUD_API_KEY, SAHAJCLOUD_EVENT, regionNodes } from '../../src/mocks/sahajcloud'

import { copy, expect, hostPage, test, widget } from './fixtures'
import { LANE_API_ORIGIN } from './lane.mjs'

/**
 * Holds SahajCloud reads until released, so a spec can measure the loading state — every read by
 * default, or just the ones `api` matches — and, for the boot panel, the interface's own code too,
 * so what is on screen is the panel that stands in before it arrives.
 */
async function hold(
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

/** The geojson feed alone — every class, every count, every bound the app draws from. */
const FEED = /\/api\/events\/geojson/

/**
 * A place whose node carries a subtitle of its own — the line the chrome can only name once the
 * region tree is cached (#494) — and whose page renders rather than redirecting. Cambridge has a
 * subtitle too, but the feed holds a single class under it, so its page opens that class instead.
 * The route and the line come off the tree, so a fixture that stops carrying one fails here
 * rather than going vacuously green.
 */
const cityNode = regionNodes.find((node) => node.slug === 'london')

if (!cityNode?.subtitle || !cityNode.name) {
  throw new Error('browser lane: the london fixture carries no name and subtitle of its own')
}

// The scenario waits on the NAME, not on the subtitle: a wait on the line under test would time
// out before anything was measured, where the shapes say how far the band actually moved.
const CITY = { route: cityNode.webPath, name: cityNode.name }

/**
 * The panel's shape, as geometry: its own width, where each band (header, the search band, body)
 * starts and how tall it is, measured from the panel's top, and the first rows of its list,
 * measured from the body's top. A placeholder and the view it stands for should draw the same
 * shape.
 */
const shape = (root: Locator) =>
  root.evaluate((host) => {
    const root = host.shadowRoot ?? document
    const visible = (el: Element) => el.getBoundingClientRect().height > 0
    const body = [...root.querySelectorAll('[data-band="body"]')].filter(visible).at(-1)

    if (!body?.parentElement) return null
    // The sheet itself, or the boot panel standing where it opens.
    const panel = (body.closest('[data-vaul-drawer]') ?? body.parentElement).getBoundingClientRect()
    const from = (top: number, el: Element) => {
      const r = el.getBoundingClientRect()

      return { top: Math.round(r.top - top), height: Math.round(r.height) }
    }
    const bands = [...body.parentElement.querySelectorAll(':scope > [data-band]')].map((el) => ({
      band: el.getAttribute('data-band'),
      ...from(panel.top, el),
    }))
    const bodyTop = body.getBoundingClientRect().top
    // A Month day's classes are a list inside a grid cell, not a row of the panel's own list, and
    // the add-a-class row that ends a list is the way in, not one of its places or classes.
    const rows = [...body.querySelectorAll('li:not(table li):not([data-sy-add-class] li)')]
      .filter(visible)
      .slice(0, 2)

    return { panel: Math.round(panel.width), bands, rows: rows.map((row) => from(bodyTop, row)) }
  })

type Shape = NonNullable<Awaited<ReturnType<typeof shape>>>

/**
 * A placeholder and the view it stands for must draw the same panel: the same bands, at the same
 * places and heights, and a list that starts where the placeholder rows did, with no placeholder
 * row taller than the row that replaces it (a real row can carry more: chips, a second line).
 */
function expectSameShape(loading: Shape, loaded: Shape, exactRows: boolean) {
  const bands = (s: Shape) => s.bands.map(({ band }) => band)

  // The panel the chrome is drawn in, before its contents: the calendar is the one view whose
  // width depends on which of it is open, so a chrome that reads the wrong one lands every band
  // in the wrong place at once (#576).
  expect(Math.abs(loading.panel - loaded.panel), 'the same panel width').toBeLessThanOrEqual(1)
  expect(bands(loading), 'the same bands, in order').toEqual(bands(loaded))
  loading.bands.forEach((band, index) => {
    expect(Math.abs(band.top - loaded.bands[index].top), `${band.band} top`).toBeLessThanOrEqual(1)
    // The body holds whatever the view lists, and the desktop panel is as tall as its content
    // (#495), so only the bands above it have a height to match; the rows below say the rest.
    if (band.band === 'body') return
    expect(
      Math.abs(band.height - loaded.bands[index].height),
      `${band.band} height`,
    ).toBeLessThanOrEqual(1)
  })
  if (loaded.rows.length === 0) return
  expect(loading.rows.length, 'placeholder rows').toBeGreaterThan(0)
  expect(Math.abs(loading.rows[0].top - loaded.rows[0].top), 'list start').toBeLessThanOrEqual(1)
  loading.rows.forEach((row, index) => {
    const real = loaded.rows[index]

    if (!real) return
    if (exactRows) {
      expect(Math.abs(real.height - row.height), `row ${index} height`).toBeLessThanOrEqual(1)

      return
    }
    expect(row.height, `row ${index} no taller than the real one`).toBeLessThanOrEqual(
      real.height + 1,
    )
    expect(
      real.height - row.height,
      `row ${index} within a line of the real one`,
    ).toBeLessThanOrEqual(32)
  })
}

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
]

// `exactRows` where the fixtures' rows carry nothing a placeholder leaves out: a country's places
// are a name and a count. The first screen opens on the online-classes row, with its line under
// the name, and the fixture classes carry chips.
// `/calendar` is the Month. The Week differs from it in both measured ways — its label is a date
// range no width bounds, where the Month's is one of twelve month names, and it keeps the 384px
// panel where the Month takes the whole widget — so both ends of that range are measured: this
// week, named in words and the shortest label the Week draws, and December 29 a year out, which
// crosses into January so its range names two years, the widest form there is, whenever this runs.
const DATED_WEEK = DateTime.now().plus({ years: 1 }).set({ month: 12, day: 29 }).toISODate()
// The Week's own list, so a route that stopped reaching it fails rather than measuring the Month
// under a name that says Week.
const onTheWeek = (page: Page) =>
  expect(widget(page).getByRole('radio', { checked: true })).toHaveText(en.calendar.view_week)

const ROUTES = [
  { name: 'the first screen', route: undefined, exactRows: false },
  { name: 'a country', route: '/gb', exactRows: true },
  { name: 'search results', route: '/search', exactRows: false },
  { name: 'a class', route: SAHAJCLOUD_EVENT.path, exactRows: false },
  { name: 'the sign-up form', route: `${SAHAJCLOUD_EVENT.path}/register`, exactRows: false },
  { name: 'the filters', route: '/filters', exactRows: false },
  { name: 'the calendar', route: '/calendar', exactRows: false },
  {
    name: "the calendar's week",
    route: '/calendar/week',
    exactRows: false,
    loaded: onTheWeek,
  },
  {
    name: "the calendar's week, dated",
    route: `/calendar/week?week=${DATED_WEEK}`,
    exactRows: false,
    loaded: onTheWeek,
  },
]

// The boot panel stands in for the map-first interface alone, which only the standalone page opened
// directly renders: every embed opens inline. The review server serves that page at `/` alone, with
// no fallback for a deep link, so the map-first form is measured on the first screen.
const STANDALONE = `/?key=${SAHAJCLOUD_API_KEY}`

const STAGES = [
  { stage: 'the boot panel', boot: true, routes: ROUTES.slice(0, 1), standalone: true },
  { stage: 'the drawer', boot: false, routes: ROUTES.slice(0, 1), standalone: true },
  { stage: 'the inline column', boot: false, routes: ROUTES, standalone: false },
]

for (const viewport of VIEWPORTS) {
  for (const { stage, boot, routes, standalone } of STAGES) {
    for (const { name, route, exactRows, loaded: settled } of routes) {
      test(`${name}: ${stage} loads in the shape it arrives in (${viewport.name})`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport)
        const release = await hold(page, { boot })

        await page.goto(standalone ? STANDALONE : hostPage('full-map.html', route))

        // The standalone page renders into its own document, with no element around it.
        const root = standalone ? page.locator('body') : widget(page)

        await expect(root.locator('[data-sy-loading]').first()).toBeVisible()
        // The boot panel is no drawer: the interface, vaul and all, has not arrived.
        if (boot) await expect(root.locator('[data-vaul-drawer]')).toHaveCount(0)
        const loading = await shape(root)

        release()
        await expect(root.locator('[data-sy-loading]')).toHaveCount(0)
        await settled?.(page)
        // The cross-fade's outgoing layer leaves after 150ms.
        await page.waitForTimeout(400)
        const loaded = await shape(root)

        expect(loading, 'a loading panel').not.toBeNull()
        expect(loaded, 'a loaded panel').not.toBeNull()
        expectSameShape(loading!, loaded!, exactRows)
      })
    }
  }
}

// `getRegion` derives a place page from the region tree and the feed, so a `hold` that releases
// both at once can only ever measure a chrome whose tree has not arrived — no route above reaches
// the one window where the chrome knows the place's own name and subtitle. Holding the feed alone
// opens it: the tree lands, the classes do not.
for (const viewport of VIEWPORTS) {
  test(`a place: its own subtitle holds the band while its classes arrive (${viewport.name})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const release = await hold(page, { api: FEED })

    await page.goto(hostPage('full-map.html', CITY.route))
    // Awaited before anything is measured: the tree arrives on its own schedule, and reading the
    // shape ahead of it would measure the cold chrome instead. The page heading is what names the
    // place inline — the drawer's own header keeps its subtitle and hides its title there, so
    // waiting on that title would wait for something this form never draws.
    await expect(
      widget(page).getByRole('heading', {
        name: copy(en.countries.place_title, { place: CITY.name }),
        exact: true,
      }),
    ).toBeVisible()
    await expect(widget(page).locator('[data-sy-loading]').first()).toBeVisible()
    const loading = await shape(widget(page))

    release()
    await expect(widget(page).locator('[data-sy-loading]')).toHaveCount(0)
    await page.waitForTimeout(400)
    const loaded = await shape(widget(page))

    expect(loading, 'a loading panel').not.toBeNull()
    expect(loaded, 'a loaded panel').not.toBeNull()
    expectSameShape(loading!, loaded!, false)
  })
}
