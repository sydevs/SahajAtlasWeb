import type { Locator, Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// The place search in the inline embed (`InlineLead`), on `full-map.html`: in one column it is
// drawn ahead of the map, so a keyboard has to reach it there too. Beside the map it heads the
// list, and a phone turned across the two layouts finds it where each draws it.

const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }

const search = (page: Page) =>
  widget(page).getByRole('combobox', { name: en.search.chrome.placeholder })
const map = (page: Page) => widget(page).locator('canvas.mapboxgl-canvas')
/** The geocoder's own live regions, which `geocoder-dom.ts` moves into the host's body. */
const hostLiveRegions = (page: Page) =>
  page.locator('body > [aria-live]:has([id$="--search-listbox__description"])')
const landmarks = (page: Page) => ({
  search: search(page),
  map: widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }),
  list: widget(page).locator('[data-band="body"] a').first(),
})

type Landmarks = Record<string, Locator>

/** The landmarks' names from the top of the page down, as they are drawn. */
async function drawnOrder(stops: Landmarks) {
  const tops = await Promise.all(
    Object.entries(stops).map(async ([name, stop]) => ({ name, y: (await stop.boundingBox())!.y })),
  )

  return tops.sort((a, b) => a.y - b.y).map(({ name }) => name)
}

/** Tabs down the page from its top, and says in which order the landmarks took focus. */
async function tabOrder(page: Page, stops: Landmarks) {
  const order: string[] = []

  for (let press = 0; press < 20 && order.length < Object.keys(stops).length; press++) {
    await page.keyboard.press('Tab')
    for (const [name, stop] of Object.entries(stops)) {
      if (order.includes(name)) continue
      if (await stop.evaluate((element) => element.matches(':focus'))) order.push(name)
    }
  }

  return order
}

/** Where the place search is drawn against the map: in the column beside it, or above it. */
async function placed(page: Page) {
  const field = await search(page).boundingBox()
  const canvas = await map(page).boundingBox()

  if (!field || !canvas) return null
  // Level with the map too: a band left out of the column lands in a row under both.
  if (field.x + field.width <= canvas.x && field.y < canvas.y + canvas.height) return 'beside'

  return field.y + field.height <= canvas.y ? 'above' : 'elsewhere'
}

// Watched failing on all three routes while the search was moved above the map in CSS alone
// (`order: -1`): Tab took the map first, then the search drawn above it.
for (const [name, route] of [
  ['the first screen', undefined],
  ['a country', '/gb'],
  ['search results', '/search'],
] as const) {
  test(`in one column, Tab takes the place search, the map and the list as drawn (${name})`, async ({
    page,
  }) => {
    await page.setViewportSize(PORTRAIT)
    await page.goto(hostPage('full-map.html', route))
    await expect(map(page)).toBeVisible()

    const stops = landmarks(page)

    await expect(stops.list).toBeVisible()
    expect(await drawnOrder(stops)).toEqual(['search', 'map', 'list'])
    expect(await tabOrder(page, stops)).toEqual(['search', 'map', 'list'])
  })
}

// Watched failing with the search's box left ahead of the map whatever the layout: its bands then
// took grid cells of their own, and the field was drawn above the map, not beside it.
test('beside the map, the place search heads the list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(hostPage('full-map.html', '/gb'))
  await expect(map(page)).toBeVisible()

  const stops = landmarks(page)

  await expect(stops.list).toBeVisible()
  expect(await placed(page)).toBe('beside')
  expect(await drawnOrder({ search: stops.search, list: stops.list })).toEqual(['search', 'list'])
})

// Watched failing two ways. With the bands held where the first layout put them, the phone on its
// side drew the search in a row of its own under the map. With one box moved across the layouts
// in place of a remount, each crossing left one more of the geocoder's live regions in the body.
test('a phone turned on its side finds the place search where each layout draws it', async ({
  page,
}) => {
  await page.setViewportSize(PORTRAIT)
  await page.goto(hostPage('full-map.html', '/gb'))
  await expect(map(page)).toBeVisible()
  expect(await placed(page)).toBe('above')
  await expect(hostLiveRegions(page)).toHaveCount(1)

  await page.setViewportSize(LANDSCAPE)
  await expect.poll(() => placed(page)).toBe('beside')

  await page.setViewportSize(PORTRAIT)
  await expect.poll(() => placed(page)).toBe('above')
  await expect(hostLiveRegions(page)).toHaveCount(1)
})
