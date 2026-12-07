import type { Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// "Show map" in the inline embed's one column (`useMapScrolledAway`): it waits for the map strip
// to scroll away above the list and stays until the list's foot comes on screen. The fixtures'
// online classes run about two screens on a screen 180px tall.
//
// A list that ends within a screen of its map never shows it, and only the unit lane pins that:
// on these host pages nothing sits below the widget, so a list that short cannot scroll its map
// away either.
test.use({ viewport: { width: 390, height: 180 } })

const scrollTo = (page: Page, top: number) => page.evaluate((y) => window.scrollTo(0, y), top)

test('on a long list, Show map shows once the map has gone and stays to the end', async ({
  page,
}) => {
  await page.goto(hostPage('full-map.html', '/search?format=online'))

  const atlas = widget(page)
  const map = atlas.locator('canvas.mapboxgl-canvas')
  const show = atlas.getByRole('button', { name: en.countries.show_map, exact: true })
  const lastRow = atlas.getByRole('link', { name: new RegExp(en.countries.add_class) })

  await expect(map).toBeVisible()
  await expect(show).toHaveCount(0)

  const mapBottom = await map.evaluate((canvas) => canvas.getBoundingClientRect().bottom + scrollY)

  await scrollTo(page, mapBottom + 10)
  await expect(show).toBeVisible()

  // Down the list until it goes, which is not before the list's last row is on screen.
  for (let top = mapBottom + 10; (await show.count()) > 0 && top < 5_000; top += 20) {
    await scrollTo(page, top)
    await page.waitForTimeout(100)
  }
  await expect(show).toHaveCount(0)
  await expect(lastRow).toBeInViewport({ ratio: 1 })
})
