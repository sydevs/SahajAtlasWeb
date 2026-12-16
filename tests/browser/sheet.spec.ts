import { SHEET_OPEN_PX } from '../../src/config/responsive'
import { SAHAJCLOUD_API_KEY } from '../../src/mocks/sahajcloud'
import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, test } from './fixtures'

// The phone sheet's stop is a machine (`views/DrawerStack/sheet-machine.ts`) fed by vaul's own
// snap echo, so only a real vaul in a real browser shows the two agreeing: the header's
// "Show more" follows the sheet's measured top, and Escape walks the same ladder it reads.
//
// That ladder is the map-first page's: the standalone page opened directly, which the review
// server serves at `/`. In an embed's expanded map, Escape closes the map instead
// (`navigation.spec.ts`).
const STANDALONE = `/?key=${SAHAJCLOUD_API_KEY}`

test.use({ viewport: { width: 390, height: 844 } })

test('Escape collapses the phone sheet to its peek, and Show more opens it again', async ({
  page,
}) => {
  await page.goto(STANDALONE)

  // The standalone page renders into its own document, with no element around it.
  const atlas = page.locator('body')
  const sheet = atlas.getByRole('dialog')
  const showMore = atlas.getByRole('button', { name: en.common.chrome.show_more, exact: true })

  await expect(sheet.getByRole('link', { name: /United Kingdom/ })).toBeVisible()
  await expect(showMore).toHaveCount(0)

  // With no step back, Escape is the sheet's own collapse.
  await sheet.getByRole('link', { name: /United Kingdom/ }).focus()
  await page.keyboard.press('Escape')

  await expect(sheet).toHaveAttribute('data-sy-peek', '')
  await expect(showMore).toBeVisible()

  // Collapsed, with nowhere left to go: the map-first page has no surface above it, so the sheet
  // stays where it is rather than reopening or closing.
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveAttribute('data-sy-peek', '')

  await showMore.click()

  await expect(sheet).not.toHaveAttribute('data-sy-peek', '')
  await expect(showMore).toHaveCount(0)
})

// The fit is measured off the live body (`use-fit-snap.ts`) and handed to vaul as a stop, so only a
// real browser shows the sheet landing on it.
test('a short list opens at its last row, and a long one at the open stop', async ({ page }) => {
  const atlas = page.locator('body')
  const sheet = atlas.getByRole('dialog')
  const shown = () =>
    sheet.evaluate((el) => Math.round(innerHeight - el.getBoundingClientRect().top))

  // The country page's three rows end below the open stop. The standalone page reads no route
  // from its address, so the spec clicks its way in.
  await page.goto(STANDALONE)
  await sheet.getByRole('link', { name: /United Kingdom/ }).click()

  const lastRow = sheet.getByRole('link', { name: /Add a class in United Kingdom/ })

  await expect(lastRow).toBeVisible()
  await expect.poll(shown).toBeLessThan(SHEET_OPEN_PX)

  // No blank band under it: the row ends within the sheet's last few pixels.
  const bottom = await lastRow.evaluate((el) => innerHeight - el.getBoundingClientRect().bottom)

  expect(bottom).toBeGreaterThanOrEqual(0)
  expect(bottom).toBeLessThan(24)

  // The online roll-up runs past the open stop, so the map keeps its share above it.
  await sheet.getByRole('link', { name: /Online classes/ }).click()
  await expect(
    atlas.getByRole('heading', {
      name: en.countries.online_place_title.replace('%{place}', 'United Kingdom'),
      exact: true,
    }),
  ).toBeVisible()
  await expect.poll(shown).toBe(SHEET_OPEN_PX)
})

test('Escape back from a country leaves the first screen open', async ({ page }) => {
  await page.goto(STANDALONE)

  const atlas = page.locator('body')
  const sheet = atlas.getByRole('dialog')
  const country = sheet.getByRole('link', { name: /United Kingdom/ })

  await country.click()
  await expect(atlas.getByRole('heading', { name: 'United Kingdom', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(country).toBeVisible()

  // ⚠ The defect is a reset vaul's close sends half a second later (`closeDrawer`), so this
  // asserts an absence across that timer: a wait IS the assertion here. A slower runner fires the
  // timer later and passes vacuously, never falsely red.
  await page.waitForTimeout(1_000)
  await expect(sheet).not.toHaveAttribute('data-sy-peek', '')
})

// An Android app shrinks its whole WebView as the keyboard slides in, one resize per frame, so the
// layout viewport shrinks with the visual one, as it does here. Vaul's keyboard handling expects
// the visual one alone to shrink, and walked the sheet further up at each step, until the field
// being typed into was off the top.
test('in an Android app, the keyboard leaves the search field on screen', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.set(window, 'SahajAtlasHost', { postMessage: () => undefined })
  })
  await page.goto(STANDALONE)

  const sheet = page.getByRole('dialog')
  const search = sheet.getByRole('combobox')

  await search.click()

  for (const height of [760, 700, 640, 580, 520]) {
    await page.setViewportSize({ width: 390, height })
    // Vaul answers each resize from the sheet's position at that moment, so one at a time.
    await expect.poll(() => sheet.evaluate(() => innerHeight)).toBe(height)
  }

  // ⚠ The sheet eases to its stop, and a field on its way off screen still reads as shown, so the
  // wait is part of the assertion.
  await page.waitForTimeout(1_000)
  await expect(search).toBeInViewport({ ratio: 1 })
})
