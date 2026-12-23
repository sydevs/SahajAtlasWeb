import type { Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// "Show map" in the inline embed's one column (`useMapScrolledAway`): it waits for the map strip
// to scroll away above the list and stays until the list's foot comes on screen. A list that ends
// within a screen of its map never shows it, and only the unit lane pins that — on these host
// pages nothing sits below the widget, so a list that short cannot scroll its map away either.

// The fixtures' online classes run about two screens on a screen 180px tall.
test.use({ viewport: { width: 390, height: 180 } })

const scrollTo = (page: Page, top: number) => page.evaluate((y) => window.scrollTo(0, y), top)
const mapBottom = (page: Page) =>
  widget(page)
    .locator('canvas.mapboxgl-canvas')
    .evaluate((canvas) => canvas.getBoundingClientRect().bottom + scrollY)

// `overflow-trap.html` is wemeditate.com's stylesheet, which traps `position: sticky`: there the
// button sat at the list's foot, off the screen, until `useStickyFallback`. Watched failing. The
// last case is a browser that cannot range a scroll animation, where a scroll listener moves it.
for (const [host, timeline] of [
  ['full-map.html', true],
  ['overflow-trap.html', true],
  ['overflow-trap.html', false],
] as const) {
  test(`on a long list, Show map shows once the map has gone and stays to the end (${host}${timeline ? '' : ', no ScrollTimeline'})`, async ({
    page,
  }) => {
    if (!timeline) await page.addInitScript(() => Reflect.deleteProperty(window, 'ScrollTimeline'))
    await page.goto(hostPage(host, '/search?format=online'))

    const atlas = widget(page)
    const map = atlas.locator('canvas.mapboxgl-canvas')
    const show = atlas.getByRole('button', { name: en.countries.show_map, exact: true })
    const lastRow = atlas.getByRole('link', { name: new RegExp(en.countries.add_class) })

    await expect(map).toBeVisible()
    await expect(show).toHaveCount(0)

    const below = (await mapBottom(page)) + 10

    await scrollTo(page, below)
    // In the viewport, not merely rendered: on a page that traps sticky it renders below the list.
    await expect(show).toBeInViewport({ ratio: 1 })

    // And it stays put as the page scrolls on, which nothing but sticking (or its stand-in) does.
    const top = () => show.evaluate((element) => Math.round(element.getBoundingClientRect().top))
    const held = await top()

    await scrollTo(page, below + 60)
    await expect.poll(top).toBe(held)

    // Down the list until it goes, which is not before the list's last row is on screen.
    for (let top = below; (await show.count()) > 0 && top < 5_000; top += 20) {
      await scrollTo(page, top)
      await page.waitForTimeout(100)
    }
    await expect(show).toHaveCount(0)
    await expect(lastRow).toBeInViewport({ ratio: 1 })
  })
}

// Held in every frame of a scroll while "Show map" arriving grows the page under it
// (`stickyAnimation`). Watched failing: the place search jumped for two frames.
test('on a page that traps sticky, the place search holds still as Show map arrives', async ({
  page,
}) => {
  await page.goto(hostPage('overflow-trap.html', '/search?format=online'))

  const atlas = widget(page)
  const band = atlas.locator('.sy-results-band')
  const show = atlas.getByRole('button', { name: en.countries.show_map, exact: true })

  // The band is stuck, and the map not yet gone.
  await scrollTo(page, (await mapBottom(page)) - 120)
  await expect(show).toHaveCount(0)

  const tops = await band.evaluate(
    (element) =>
      new Promise<number[]>((done) => {
        const seen: number[] = []
        const sample = () => {
          seen.push(Math.round(element.getBoundingClientRect().top))
          if (seen.length < 40) requestAnimationFrame(sample)
          else done(seen)
        }

        scrollBy({ top: 200, behavior: 'smooth' })
        requestAnimationFrame(sample)
      }),
  )

  await expect(show).toBeInViewport()
  expect(new Set(tops).size, `the place search moved: ${tops.join(' ')}`).toBe(1)
})

// A trap set after load, by a class or a scroll lock on `<html>` and `<body>`, resizes nothing, and
// the parts are held from then on. Watched failing with nothing watching those attributes.
test('on a page that starts trapping sticky after load, the place search still holds', async ({
  page,
}) => {
  await page.goto(hostPage('full-map.html', '/search?format=online'))

  const band = widget(page).locator('.sy-results-band')
  const top = () => band.evaluate((element) => Math.round(element.getBoundingClientRect().top))
  const start = (await mapBottom(page)) - 120

  await scrollTo(page, start)

  const held = await top()

  await page.evaluate(() => {
    for (const node of [document.documentElement, document.body]) node.style.overflowX = 'hidden'
  })
  await scrollTo(page, start + 60)
  await expect.poll(top).toBe(held)
})
