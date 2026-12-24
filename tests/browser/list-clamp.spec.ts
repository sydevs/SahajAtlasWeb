import type { Locator, Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { copy, expect, hostPage, test, widget, withScriptParams } from './fixtures'

// `collapse=true` cuts a long inline list with "Show more" (`ListClamp`). The fixtures' lists are
// short, so the screens here are too.

// The box's own max-height is the cut, once the list is long enough to be cut, and the cut plus
// 96px of slack until then — so it reads the cut on a short list too.
const clamp = (page: Page) => widget(page).locator('[data-sy-list-clamp]')
const showMore = (page: Page) =>
  widget(page).getByRole('button', { name: en.common.chrome.show_more, exact: true })

const heightOf = (locator: Locator) =>
  locator.evaluate((element) => Math.round(element.getBoundingClientRect().height))

// The first paint waits on the map chunk and the feed, past `expect`'s default 5s on a cold lane.
const open = async (page: Page, route: string, params = 'collapse=true') => {
  if (params) await withScriptParams(page, params)
  await page.goto(hostPage('full-map.html', route))
  await expect(clamp(page)).toBeVisible({ timeout: 15_000 })
}

test.describe('in one column', () => {
  test.use({ viewport: { width: 390, height: 200 } })

  test('cuts nothing unless the script asks', async ({ page }) => {
    await open(page, '/gb/online', '')
    await expect(clamp(page)).toHaveCSS('max-height', 'none')
    await expect(showMore(page)).toHaveCount(0)
  })

  test('cuts a long list to half the screen, and Show more shows the rest', async ({ page }) => {
    await open(page, '/gb/online')
    await expect(showMore(page)).toBeVisible()
    expect(await heightOf(clamp(page))).toBe(100)

    await showMore(page).click()
    await expect(showMore(page)).toHaveCount(0)
    expect(await heightOf(clamp(page))).toBeGreaterThan(100)
    // Focus goes on to the first row the cut was hiding, rather than dropping to the page.
    await expect(clamp(page).locator('a:focus')).toHaveCount(1)
  })

  test('once opened, keeps every list whole for the rest of the visit', async ({ page }) => {
    await open(page, '/gb/online')
    await showMore(page).click()
    await widget(page)
      .getByRole('button', { name: copy(en.common.chrome.back_to, { title: 'United Kingdom' }) })
      .click()
    // The same long list again, in a view of its own: it opens whole.
    await widget(page)
      .getByRole('link', { name: new RegExp(`^${en.countries.online_title}`) })
      .click()
    await expect(clamp(page)).toBeVisible()
    await expect(clamp(page)).toHaveCSS('max-height', 'none')
    await expect(showMore(page)).toHaveCount(0)
    // A new visit starts short again.
    await page.reload()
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

  test('shows a list a little over the cap whole, and adds no room below it', async ({ page }) => {
    await open(page, '/gb')
    // 50% of 200, plus the slack: the list sits inside it, so it is never cut.
    await expect(clamp(page)).toHaveCSS('max-height', '196px')
    const box = await heightOf(clamp(page))

    expect(box).toBeGreaterThan(100)
    expect(box).toBeLessThan(196)
    await expect(showMore(page)).toHaveCount(0)
    // The box stops at the list, so the slack it allows for adds no room under it.
    const overflow = await clamp(page).evaluate(
      (element) => element.scrollHeight - element.clientHeight,
    )

    expect(overflow).toBe(0)
  })
})

test.describe('on a wide widget', () => {
  test.use({ viewport: { width: 1280, height: 500 } })

  test('cuts at 80% of the screen beside the map', async ({ page }) => {
    await open(page, '/gb')
    // 80% of 500, plus the slack.
    await expect(clamp(page)).toHaveCSS('max-height', '496px')
  })

  test('cuts at half the screen with no map beside the list', async ({ page }) => {
    await open(page, '/gb', 'collapse=true&map=false')
    // 50% of 500, plus the slack: a wide map-less embed counts as one column.
    await expect(clamp(page)).toHaveCSS('max-height', '346px')
  })
})
