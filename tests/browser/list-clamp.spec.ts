import type { Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

// `collapse=true` cuts a long inline list to part of the screen with "Show more" (`ListClamp`):
// half of it in one column, 80% beside the map. The fixtures' lists are short, so the screens
// here are too.

const clamp = (page: Page) => widget(page).locator('[data-sy-list-clamp]')
const showMore = (page: Page) =>
  widget(page).getByRole('button', { name: en.common.chrome.show_more, exact: true })

const heightOf = (page: Page, selector: string) =>
  clamp(page)
    .locator(selector)
    .first()
    .evaluate((box) => Math.round(box.getBoundingClientRect().height))

// The probe the cap is read off: as tall as the cap, whether or not the list reaches it.
const capOf = (page: Page) => heightOf(page, 'xpath=./div[1]')

// The first paint waits on the map chunk and the feed, past `expect`'s default 5s on a cold lane.
const open = async (page: Page, route: string, hostFile = 'short-lists.html') => {
  await page.goto(hostPage(hostFile, route))
  await expect(clamp(page)).toBeVisible({ timeout: 15_000 })
}

test.describe('in one column', () => {
  test.use({ viewport: { width: 390, height: 200 } })

  test('cuts nothing unless the script asks', async ({ page }) => {
    await open(page, '/gb/online', 'full-map.html')
    expect(await capOf(page)).toBe(0)
    await expect(showMore(page)).toHaveCount(0)
  })

  test('cuts a long list to half the screen, and Show more shows the rest', async ({ page }) => {
    await open(page, '/gb/online')
    expect(await capOf(page)).toBe(100)
    await expect(showMore(page)).toBeVisible()
    expect(await heightOf(page, 'xpath=.')).toBe(100)

    await showMore(page).click()
    await expect(showMore(page)).toHaveCount(0)
    expect(await heightOf(page, 'xpath=.')).toBeGreaterThan(100)
    // Focus goes on to the first row the cut was hiding, rather than dropping to the page.
    await expect(clamp(page).locator('a:focus')).toHaveCount(1)
  })

  test('once opened, keeps every list whole for the rest of the visit', async ({ page }) => {
    await open(page, '/gb/online')
    await showMore(page).click()
    await widget(page)
      .getByRole('button', { name: /^Back to / })
      .click()
    // The same long list again, in a view of its own: it opens whole.
    await widget(page)
      .getByRole('link', { name: new RegExp(`^${en.countries.online_title}`) })
      .click()
    await expect(widget(page).getByRole('button', { name: /^Back to / })).toBeVisible()
    await expect(clamp(page)).toBeVisible()
    expect(await capOf(page)).toBe(0)
    await expect(showMore(page)).toHaveCount(0)
    // A new visit starts short again.
    await page.goto(hostPage('short-lists.html', '/gb/online'))
    await expect(showMore(page)).toBeVisible({ timeout: 15_000 })
  })

  test('opens for the keyboard as focus reaches a row under the cut', async ({ page }) => {
    await open(page, '/gb/online')
    await expect(showMore(page)).toBeVisible()
    const last = clamp(page).locator('a').last()

    await last.focus()
    await expect(showMore(page)).toHaveCount(0)
    await expect(last).toBeInViewport()
  })

  test('shows a list a little over the cap whole', async ({ page }) => {
    await open(page, '/gb')
    expect(await capOf(page)).toBe(100)
    expect(await heightOf(page, 'xpath=.')).toBeGreaterThan(100)
    await expect(showMore(page)).toHaveCount(0)
  })
})

test.describe('beside the map', () => {
  test.use({ viewport: { width: 1280, height: 500 } })

  test('cuts at 80% of the screen', async ({ page }) => {
    await open(page, '/gb')
    expect(await capOf(page)).toBe(400)
  })
})
