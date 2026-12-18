import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// A dialog the inline embed opens portals to the theme root, which sits in the HOST's stacking
// context, so the host's own chrome competes with it. Watched failing at `z-50`, centred: the host's
// cookie notice covered the footer, and the header the ×, on a phone-sized screen.

const PHONE = { width: 375, height: 560 }

test.use({ viewport: PHONE })

test("a phone's Filters dialog fills the screen, above the host's header and cookie notice", async ({
  page,
}) => {
  await page.goto(hostPage('page-builder.html'))
  // `pointer-events: auto`, as a cookie notice sets it, so it stays tappable while a modal locks
  // the page — and so a hit test meets it wherever it paints over the dialog.
  await page.evaluate(() =>
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="host-header" style="position:fixed;inset:0 0 auto;height:72px;z-index:1000;pointer-events:auto;background:#123"></div>
       <div id="host-cookies" style="position:fixed;inset:auto 0 0;height:120px;z-index:99999;pointer-events:auto;background:#ffd"></div>`,
    ),
  )

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.filters.chrome.title, exact: true }).click()

  const dialog = atlas.getByRole('dialog')

  await expect(dialog).toBeVisible()
  expect(await dialog.boundingBox()).toEqual({ x: 0, y: 0, ...PHONE })

  // The × leads the dialog and its footer's controls close it, so both ends must take a tap.
  const reached = await dialog.evaluate((element) => {
    const buttons = [...element.querySelectorAll('button')]

    return [buttons[0], buttons.at(-1)!].map((button) => {
      const box = button.getBoundingClientRect()
      const root = element.getRootNode() as ShadowRoot

      return button.contains(root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
        ? 'reached'
        : button.getAttribute('aria-label') || button.textContent
    })
  })

  expect(reached).toEqual(['reached', 'reached'])
})
