import type { Page } from '@playwright/test'

import { regionNodes, sahajCloud } from '../../src/mocks/sahajcloud'

import { LANE_ORIGIN, atlasRoute, expect, hostPage, test, widget } from './fixtures'
import { LANE_PORT } from './lane.mjs'

// The home view (H): where the page's own address opens, with no write to it. A host whose
// client record names a home region used to see its page address rewritten on load
// (`/locatelessons` became `/locatelessons/nl`), so every visit began on a different URL than the
// host linked to. Now the bare page shows the home region, in both routing modes, and the world
// list takes `/world`. The fixture client has no home region, so each test gives it one.

const UK = regionNodes.find((node) => node.slug === 'gb')!
/** A row only the United Kingdom's own page has, and the world list does not. */
const CAMBRIDGESHIRE = /^Cambridgeshire \d+$/
/** A row only the world list has. */
const WORLD_UK = /United Kingdom/

/** The fixture client, with a home region, and optionally the mount key path routing reads. */
const clientWithHome = (embed: string | null) => ({
  status: 200,
  json: {
    ...(sahajCloud.clientMe as Record<string, unknown>),
    user: {
      ...((sahajCloud.clientMe as { user: Record<string, unknown> }).user ?? {}),
      region: UK,
      canonical: { enabled: embed !== null, embed },
    },
  },
})

test.describe('query routing', () => {
  test('opens a host with a home region on it, and leaves the page address alone', async ({
    page,
    lane,
  }) => {
    await lane.answerSahajCloud('/clients/me', clientWithHome(null))
    await page.goto(hostPage('full-map.html'))

    const atlas = widget(page)

    await expect(atlas.getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    expect(atlasRoute(page)).toBeNull()
    expect(new URL(page.url()).pathname).toBe('/__review/full-map.html')
  })

  test('shows the world list at /world, and reads the home region spelled out as the bare page', async ({
    page,
    lane,
  }) => {
    await lane.answerSahajCloud('/clients/me', clientWithHome(null))
    await page.goto(hostPage('full-map.html', '/world'))

    const atlas = widget(page)

    await expect(atlas.getByRole('link', { name: WORLD_UK })).toBeVisible()
    await expect(atlas.getByRole('link', { name: CAMBRIDGESHIRE })).toHaveCount(0)
    expect(atlasRoute(page)).toBe('/world')

    await page.goto(hostPage('full-map.html', '/gb'))
    await expect(widget(page).getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    // The old spelling is replaced by the bare page, which shows the same view.
    await expect.poll(() => atlasRoute(page)).toBeNull()
  })
})

test.describe('path routing', () => {
  const PAGE = '/__review/pathmode'
  const embed = `localhost:${LANE_PORT}${PAGE}`

  test('opens on the home region at the bare page, /world opens the world list, /gb folds', async ({
    page,
    lane,
  }) => {
    await lane.answerSahajCloud('/clients/me', clientWithHome(embed))
    await page.goto(PAGE)

    const atlas = widget(page)

    await expect(atlas.getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(PAGE)

    await page.goto(`${PAGE}/world`)
    await expect(atlas.getByRole('link', { name: WORLD_UK })).toBeVisible()
    await expect(atlas.getByRole('link', { name: CAMBRIDGESHIRE })).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe(`${PAGE}/world`)

    await page.goto(`${PAGE}/gb`)
    await expect(atlas.getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    await expect.poll(() => new URL(page.url()).pathname).toBe(PAGE)
    expect(new URL(page.url()).origin).toBe(LANE_ORIGIN)
  })

  test('base= mounts with no prefix on the record, and a deep link under it opens there', async ({
    page,
    lane,
  }) => {
    await lane.answerSahajCloud('/clients/me', clientWithHome(null))
    await withScriptParams(page, `base=${PAGE}`, /\/__review\/pathmode/)
    await page.goto(`${PAGE}/world`)

    const atlas = widget(page)

    await expect(atlas.getByRole('link', { name: WORLD_UK })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(`${PAGE}/world`)

    // The home region arrives with the record, after the router mounted, and the bare page adopts it.
    await page.goto(PAGE)
    await expect(widget(page).getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(PAGE)
  })

  test('no base= still reads the record, and warns that the script should send it', async ({
    page,
    lane,
  }) => {
    const warnings: string[] = []

    page.on('console', (message) => {
      if (message.type() === 'warning' && message.text().includes('base='))
        warnings.push(message.text())
    })
    await lane.answerSahajCloud('/clients/me', clientWithHome(embed))
    await page.goto(`${PAGE}/world`)

    await expect(widget(page).getByRole('link', { name: WORLD_UK })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(`${PAGE}/world`)
    await expect.poll(() => warnings.length).toBeGreaterThan(0)
    expect(warnings[0]).toContain('deprecated')
  })
})

/**
 * Serves the host page with `extra` on its loader's script URL, which the fixture pages cannot.
 * The page is rewritten rather than the request, because the loader reads its configuration off
 * the script element's own `src`.
 */
const withScriptParams = (page: Page, extra: string, host = /\/__review\/full-map\.html/) =>
  page.route(host, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace('/auto.js?', `/auto.js?${extra}&`)

    await route.fulfill({ response, body })
  })

test.describe('the script parameters', () => {
  test('home= sets the home view, and a page naming another route does not move it', async ({
    page,
  }) => {
    await withScriptParams(page, 'home=/gb')
    await page.goto(hostPage('full-map.html'))

    const atlas = widget(page)

    await expect(atlas.getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    expect(atlasRoute(page)).toBeNull()

    // `/world` is the world list beside a home view, and the bare page is still the home view.
    await page.goto(hostPage('full-map.html', '/world'))
    await expect(widget(page).getByRole('link', { name: WORLD_UK })).toBeVisible()
  })

  test('atlas= still works as an alias, warns once, and loses to home=', async ({ page }) => {
    const warnings: string[] = []

    page.on('console', (message) => {
      if (message.type() === 'warning' && message.text().includes('deprecated'))
        warnings.push(message.text())
    })
    await withScriptParams(page, 'atlas=/nl&home=/gb')
    await page.goto(hostPage('full-map.html'))

    await expect(widget(page).getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('home=')
  })
})

test.describe('an iframe embed', () => {
  test('opens on the home region at the bare address, with no redirect', async ({ page, lane }) => {
    await lane.answerSahajCloud('/clients/me', clientWithHome(null))
    await page.goto(hostPage('iframe.html'))

    const frame = page.frameLocator('iframe').first()

    await expect(frame.getByRole('link', { name: CAMBRIDGESHIRE })).toBeVisible()

    const framed = page.frames().find((candidate) => candidate !== page.mainFrame())!

    expect(new URL(framed.url()).pathname).toBe('/')
    expect(new URL(framed.url()).search).toBe(
      '?key=' + new URL(framed.url()).searchParams.get('key') + '&map=false',
    )
  })
})
