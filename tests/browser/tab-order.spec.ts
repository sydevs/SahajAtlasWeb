import type { Locator, Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// The place search in the inline embed (`InlineLead`, `useLeadBox`), on `full-map.html`: in one
// column it is drawn ahead of the map, so a keyboard has to reach it there too. Beside the map it
// heads the list, and a phone turned across the two layouts moves it without losing what it holds.

const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }

const search = (page: Page) =>
  widget(page).getByRole('combobox', { name: en.search.chrome.placeholder })
const map = (page: Page) => widget(page).locator('canvas.mapboxgl-canvas')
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
  if (field.x + field.width <= canvas.x) return 'beside'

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

// Watched failing with the search rendered in place beside the map and through a portal above it:
// React remounts it between the two, so the field came back empty and unfocused.
test('a phone turned on its side keeps what was typed, and the field still searches', async ({
  page,
}) => {
  await page.setViewportSize(PORTRAIT)
  await page.goto(hostPage('full-map.html', '/gb'))
  await expect(map(page)).toBeVisible()

  const field = search(page)
  const lookedUp = (text: string) =>
    page.waitForRequest((request) => {
      const url = new URL(request.url())

      return url.pathname.startsWith('/search/geocode/v6/') && url.searchParams.get('q') === text
    })

  await field.click()
  await page.keyboard.type('Rams')
  expect(await placed(page)).toBe('above')

  await page.setViewportSize(LANDSCAPE)
  await expect.poll(() => placed(page)).toBe('beside')
  await expect(field).toHaveValue('Rams')
  await expect(field).toBeFocused()

  // The field's own listeners came with it: what is typed after the move is still looked up.
  const lookup = lookedUp('Ramsden')

  await page.keyboard.type('den')
  await lookup

  await page.setViewportSize(PORTRAIT)
  await expect.poll(() => placed(page)).toBe('above')
  await expect(field).toHaveValue('Ramsden')
  await expect(field).toBeFocused()
})
