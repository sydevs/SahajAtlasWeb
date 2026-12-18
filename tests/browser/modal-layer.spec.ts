import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// Watched failing at `z-50`, centred: the host's header covered the ×, and its cookie notice the
// footer, on a phone-sized screen.

const PHONE = { width: 375, height: 560 }

test.use({ viewport: PHONE })

test("a phone's Filters dialog fills the screen, above the host's header and cookie notice", async ({
  page,
}) => {
  await page.goto(hostPage('page-builder.html'))
  // `pointer-events: auto`, as a cookie notice sets it, so both stay tappable while the modal locks
  // the page, and so a hit test meets them wherever they paint over the dialog.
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
