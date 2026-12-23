import type { Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'
import { sahajCloud } from '../../src/mocks/sahajcloud'

import { expect, hostPage, test, widget } from './fixtures'
import { LANE_API_ORIGIN } from './lane.mjs'

// A host listing several languages on the script's `locale` gets a language button, and the
// widget opens in the page's `<html lang>` only when the host listed it (`requestedLocale`).
// Each scenario was watched failing against the defect its name rules out.

/** The host page in `lang`, its script listing `locales`, with SahajCloud publishing three. */
const open = async (page: Page, locales: string, lang: string, route?: string) => {
  await page.route(`${LANE_API_ORIGIN}/api/globals/sy-atlas-config*`, (route) =>
    route.fulfill({
      json: { ...(sahajCloud.atlasConfig as object), availableLocales: ['en', 'fr', 'de'] },
    }),
  )
  await page.route(/\/__review\/full-map\.html/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text())
      .replace('<html lang="en">', `<html lang="${lang}">`)
      .replace('/auto.js?', `/auto.js?locale=${locales}&`)

    await route.fulfill({ response, body })
  })
  await page.goto(hostPage('full-map.html', route))
}

/** The language the widget runs in: its scope root's `lang` (`Widget.tsx`). */
const widgetLang = (page: Page) => widget(page).locator('[role="region"][lang]').first()

/** The language button: its visible face is the language's code. */
const languageButton = (page: Page) =>
  widget(page).getByRole('button', { name: /^\S.*: \S+ [A-Z]{2}$/ })

test('a listed page language opens the widget in it, and the button switches it', async ({
  page,
}) => {
  await open(page, 'en,fr,de', 'fr')

  const button = languageButton(page)

  await expect(button).toHaveText(/FR$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'fr')

  await button.click()
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await expect(button).toHaveText(/EN$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'en')
})

test('the open map carries it in its corner, beside Close map', async ({ page }) => {
  await open(page, 'en,fr,de', 'fr')
  await widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  const corner = widget(page).locator('.sy-map-corner')

  await expect(corner.locator('[data-sy-close-map]')).toBeVisible()
  await expect(languageButton(page)).toHaveCount(1)
  await expect(corner.getByRole('button', { name: /^\S.*: \S+ [A-Z]{2}$/ })).toHaveText(/FR$/)
})

test('over the full-width calendar its row carries it and Close map, and the corner hides', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, 'en,fr,de', 'fr', '/calendar')
  await widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  const calendar = widget(page).locator('[data-vaul-drawer]')
  const close = calendar.getByRole('button', { name: en.countries.close_map })

  await expect(close).toBeVisible()
  await expect(calendar.getByRole('button', { name: /^\S.*: \S+ [A-Z]{2}$/ })).toBeVisible()
  await expect(widget(page).locator('.sy-map-corner')).toBeHidden()

  await close.click()
  await expect(close).toHaveCount(0)
})

test('a page language the host did not list opens in the first listed one', async ({ page }) => {
  await open(page, 'de,en', 'fr')
  await expect(languageButton(page)).toHaveText(/DE$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'de')
})

test('a single language shows no button', async ({ page }) => {
  await open(page, 'fr', 'fr')
  await expect(widget(page).getByRole('search')).toBeVisible()
  await expect(languageButton(page)).toHaveCount(0)
})
