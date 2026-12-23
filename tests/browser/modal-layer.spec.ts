import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// Watched failing at `z-50`, centred: the host's header covered the ×, and its cookie notice the
// footer, on a phone-sized screen. `stacking-trap.html` was watched failing at
// `z-index: 2147483000`: no z-index leaves the ancestor's stacking context, the top layer does.

const PHONE = { width: 375, height: 560 }

test.use({ viewport: PHONE })

const hosts = [
  { page: 'page-builder.html', name: 'a header and cookie notice over the page' },
  { page: 'stacking-trap.html', name: 'a header outside an ancestor that caps its z-index' },
]

for (const host of hosts) {
  test(`a phone's Filters dialog fills the screen, above ${host.name}`, async ({ page }) => {
    await page.goto(hostPage(host.page))
    // `pointer-events: auto`, as a cookie notice sets it, so both stay tappable while the modal
    // locks the page, and so a hit test meets them wherever they paint over the dialog.
    await page.evaluate(() => {
      document.querySelector('header')!.style.pointerEvents = 'auto'
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div style="position:fixed;inset:auto 0 0;height:120px;z-index:99999;pointer-events:auto;background:#ffd"></div>',
      )
    })

    const atlas = widget(page)

    await atlas.getByRole('button', { name: en.filters.chrome.title, exact: true }).click()

    const dialog = atlas.getByRole('dialog')

    await expect(dialog).toBeVisible()
    expect(await dialog.boundingBox()).toEqual({ x: 0, y: 0, ...PHONE })

    // The header's × and the footer's Close share their name. A trial click fails naming whatever
    // intercepts it.
    const closes = dialog.getByRole('button', { name: en.common.chrome.close, exact: true })

    await expect(closes).toHaveCount(2)
    for (const close of await closes.all()) await close.click({ trial: true, timeout: 2000 })
  })
}

// The expanded map is the one surface that portals past `overlayContainer()`, so it is held apart.
test("the expanded map draws over a host's button outside an ancestor that caps its z-index", async ({
  page,
}) => {
  await page.goto(hostPage('stacking-trap.html'))

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.countries.expand_map, exact: true }).click()
  await expect(atlas.locator('[data-sy-frame]')).toBeVisible()

  // The page's fixed Top button (z-index 9999), made hit-testable as a cookie notice is.
  const topmost = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(
      (node) => node.textContent === 'Top',
    )!
    const box = button.getBoundingClientRect()

    button.style.pointerEvents = 'auto'

    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.tagName
  })

  expect(topmost).toBe('SAHAJ-ATLAS')
})
