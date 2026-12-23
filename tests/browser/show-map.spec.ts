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

// `overflow-trap.html` is wemeditate.com's stylesheet, which traps `position: sticky`: there the
// button sat at the list's foot, off the screen, until `useStickyFallback`. Watched failing.
for (const host of ['full-map.html', 'overflow-trap.html']) {
  test(`on a long list, Show map shows once the map has gone and stays to the end (${host})`, async ({
    page,
  }) => {
    await page.goto(hostPage(host, '/search?format=online'))

    const atlas = widget(page)
    const map = atlas.locator('canvas.mapboxgl-canvas')
    const show = atlas.getByRole('button', { name: en.countries.show_map, exact: true })
    const lastRow = atlas.getByRole('link', { name: new RegExp(en.countries.add_class) })

    await expect(map).toBeVisible()
    await expect(show).toHaveCount(0)

    const mapBottom = await map.evaluate(
      (canvas) => canvas.getBoundingClientRect().bottom + scrollY,
    )

    await scrollTo(page, mapBottom + 10)
    // In the viewport, not merely rendered: on a page that traps sticky it renders below the list.
    await expect(show).toBeInViewport({ ratio: 1 })

    // Down the list until it goes, which is not before the list's last row is on screen.
    for (let top = mapBottom + 10; (await show.count()) > 0 && top < 5_000; top += 20) {
      await scrollTo(page, top)
      await page.waitForTimeout(100)
    }
    await expect(show).toHaveCount(0)
    await expect(lastRow).toBeInViewport({ ratio: 1 })
  })
}

// Held where sticking would put it in every frame of a scroll, while "Show map" arriving grows
// the page under it: keyframes spread over the page's whole scroll range slipped by that growth
// for two frames until they were laid again, and the place search jumped (`useStickyFallback`).
test('on a page that traps sticky, the place search holds still as Show map arrives', async ({
  page,
}) => {
  await page.goto(hostPage('overflow-trap.html', '/search?format=online'))

  const atlas = widget(page)
  const band = atlas.locator('.sy-results-band')
  const show = atlas.getByRole('button', { name: en.countries.show_map, exact: true })
  const mapBottom = await atlas
    .locator('canvas.mapboxgl-canvas')
    .evaluate((canvas) => canvas.getBoundingClientRect().bottom + scrollY)

  // The band is stuck, and the map not yet gone.
  await scrollTo(page, mapBottom - 120)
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
