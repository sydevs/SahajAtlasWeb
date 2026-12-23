import type { Locator, Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// A modal dialog locks the host page's scrolling and leaves its own content scrolling: Radix's
// `react-remove-scroll` checks the event's target against the dialog, and inside the shadow root
// that target is the `<sahaj-atlas>` host, so content beside the overlay had every wheel and
// touchmove cancelled. Nesting `Content` inside `Overlay` is the fix. Watched failing without it.

test.use({ viewport: { width: 390, height: 400 } })

/** Marks the first box under `within` that has more to show than it holds, and returns it. */
async function scroller(within: Locator) {
  const found = await within.evaluate((root) => {
    const node = [root, ...root.querySelectorAll('*')].find(
      (element) =>
        /auto|scroll/.test(getComputedStyle(element).overflowY) &&
        element.scrollHeight > element.clientHeight + 20,
    )

    node?.setAttribute('data-scroll-probe', '')

    return Boolean(node)
  })

  expect(found, 'nothing in it can scroll, so the case asks nothing').toBe(true)

  return widget(within.page()).locator('[data-scroll-probe]')
}

async function wheelOver(page: Page, within: Locator) {
  const element = (await scroller(within)).first()
  const box = await element.boundingBox()
  const pageTop = await page.evaluate(() => scrollY)

  await page.mouse.move(box!.x + box!.width / 2, box!.y + Math.min(box!.height / 2, 60))
  await page.mouse.wheel(0, 300)

  await expect.poll(() => element.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => scrollY), 'the page behind the dialog scrolled').toBe(pageTop)
}

test('the expanded map’s list scrolls under the wheel', async ({ page }) => {
  await page.goto(hostPage('full-map.html', '/search?format=online'))

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  const sheet = atlas.locator('[data-vaul-drawer]')

  await expect(sheet.getByRole('link').first()).toBeVisible()
  await wheelOver(page, sheet)
})

test('a modal’s content scrolls under the wheel', async ({ page }) => {
  await page.goto(hostPage('full-map.html', '/search?format=online'))

  const atlas = widget(page)

  await atlas
    .getByRole('button', { name: new RegExp(`^${en.filters.chrome.title}`) })
    .first()
    .click()

  const modal = atlas.getByRole('dialog')

  await expect(modal).toBeVisible()
  await wheelOver(page, modal)
})
