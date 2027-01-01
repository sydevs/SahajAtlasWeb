import type { Locator, Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget, withScriptParams } from './fixtures'

// The place search in the inline embed (`InlineLead`), on `full-map.html`: at every width a keyboard
// reaches the search, then the map's toolbar and the map, then the list. After a phone is turned,
// the same field is still there, and its suggestion list opens where the new layout draws it.

const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }
const DESKTOP = { width: 1280, height: 800 }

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
  // Level with the map too: a band left out of the column lands in a row under both.
  if (field.x + field.width <= canvas.x && field.y < canvas.y + canvas.height) return 'beside'

  return field.y + field.height <= canvas.y ? 'above' : 'elsewhere'
}

// Watched failing on all three routes in one column while the search was moved above the map in CSS
// alone (`order: -1`), and beside the map while the bands stayed in the list's own column: each time
// Tab took the map first.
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

  test(`beside the map, Tab takes the place search, the filters, the map, then the list (${name})`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto(hostPage('full-map.html', route))
    await expect(map(page)).toBeVisible()

    const filters = widget(page).locator(
      '[aria-haspopup="dialog"]:visible, [aria-haspopup="menu"]:visible',
    )
    const stops = { ...landmarks(page), filters: filters.first() }

    await expect(stops.list).toBeVisible()
    await expect(stops.filters).toBeVisible()
    expect(await placed(page)).toBe('beside')
    expect(await tabOrder(page, stops)).toEqual(['search', 'filters', 'map', 'list'])
  })
}

// A box or a grid row of its own would hold it: it has to stick for as long as the list
// runs. Watched failing with its bands given a box of their own.
test('beside the map, the place search sticks while the list scrolls under it', async ({
  page,
}) => {
  await page.setViewportSize(LANDSCAPE)
  await page.goto(hostPage('full-map.html', '/gb'))
  await expect(landmarks(page).list).toBeVisible()

  const top = (await search(page).boundingBox())!.y

  // Far enough that a field left in its place would be off the screen, on a page with the room.
  await page.evaluate((y) => {
    document.body.style.paddingBottom = '100vh'
    window.scrollTo(0, y)
  }, top + 100)
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(top + 50)
  expect((await search(page).boundingBox())!.y).toBeGreaterThanOrEqual(0)
})

// Watched failing with the bands rendered where each layout used to put them, ahead of the map or in
// the list's column: the field was rebuilt, and focus went to the page. With their DOM moved across
// instead, the geocoder's list opened 195px under its field.
test('turned across the two layouts, the place search keeps its focus and its list', async ({
  page,
}) => {
  await page.setViewportSize(LANDSCAPE)
  await page.goto(hostPage('full-map.html', '/gb'))
  await expect(map(page)).toBeVisible()
  await expect(landmarks(page).list).toBeVisible()
  expect(await placed(page)).toBe('beside')

  await search(page).fill('Balham')
  for (const [size, where] of [
    [PORTRAIT, 'above'],
    [LANDSCAPE, 'beside'],
  ] as const) {
    await page.setViewportSize(size)
    await expect.poll(() => placed(page)).toBe(where)
    await expect(search(page)).toBeFocused()
    await expect(search(page)).toHaveValue('Balham')
  }

  // A host's tab panel closing over the widget, held for the frames a resize is reported in. A
  // hidden widget answers no container query, so it reads as one column until it is shown.
  for (const display of ['none', '']) {
    await widget(page).evaluate(async (host, value) => {
      host.style.display = value
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    }, display)
  }
  await expect.poll(() => placed(page)).toBe('beside')
  await expect(search(page)).toHaveValue('Balham')

  const suggestion = widget(page).getByRole('option').first()

  await search(page).fill('')
  await page.keyboard.type('Rams')
  await expect(suggestion).toBeVisible()

  const gap = async () => {
    const field = (await search(page).boundingBox())!

    return (await suggestion.boundingBox())!.y - (field.y + field.height)
  }

  // Polled: the geocoder places its list off a ResizeObserver, a frame after the list shows, and
  // until then it holds the place worked out while hidden. 3 reads in 24 met that one.
  await expect.poll(gap).toBeLessThan(24)
  expect(await gap()).toBeGreaterThanOrEqual(0)
})

// Watched failing with the map-less grid left a grid from 728px: the crossing moved the search's
// bands into the view's flow, which remounts the field, and focus went to the page.
test('with no map, the place search is left alone across 728px', async ({ page }) => {
  await withScriptParams(page, 'map=false')
  await page.setViewportSize(LANDSCAPE)
  await page.goto(hostPage('full-map.html', '/gb'))
  await search(page).focus()

  for (const size of [PORTRAIT, LANDSCAPE]) {
    await page.setViewportSize(size)
    // The frames a resize is reported in, and the layout it sets measured.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    await expect(search(page)).toBeFocused()
  }
})
