import { regionNodes, sahajCloud } from '../../src/mocks/sahajcloud'

import { LANE_ORIGIN, atlasRoute, expect, hostPage, test, widget } from './fixtures'
import { LANE_PORT } from './lane.mjs'

// The landing route (L): where the page's own address opens, with no write to it. A host whose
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
})
