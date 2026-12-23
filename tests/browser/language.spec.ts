import type { Locator, Page } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'
import { sahajCloud } from '../../src/mocks/sahajcloud'

import { expect, hostPage, type Lane, test, widget, withScriptParams } from './fixtures'

// A host listing several languages on the script's `locale` gets a language button, and the
// widget opens in the page's `<html lang>` only when the host listed it (`requestedLocale`).
// Each scenario was watched failing against the defect its name rules out.

/** The host page in `lang`, its script listing `locales`, with SahajCloud publishing three. */
const open = async (page: Page, lane: Lane, locales: string, lang: string, route?: string) => {
  await lane.answerSahajCloud('/globals/sy-atlas-config', {
    status: 200,
    json: { ...(sahajCloud.atlasConfig as object), availableLocales: ['en', 'fr', 'de'] },
  })
  await withScriptParams(page, `locale=${locales}`, undefined, lang)
  await page.goto(hostPage('full-map.html', route))
}

/** The language the widget runs in: its scope root's `lang` (`Widget.tsx`). */
const widgetLang = (page: Page) => widget(page).locator('[role="region"][lang]').first()

/** The language button, in `scope`: its visible face is the language's code. */
const languageButton = (scope: Locator) =>
  scope.getByRole('button', { name: /^\S.*: \S+ [A-Z]{2}$/ })

test('a listed page language opens the widget in it, and the button switches it', async ({
  page,
  lane,
}) => {
  await open(page, lane, 'en,fr,de', 'fr')

  const button = languageButton(widget(page))

  await expect(button).toHaveText(/FR$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'fr')

  await button.click()
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await expect(button).toHaveText(/EN$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'en')
})

test('the open map carries it in its corner, beside Close map', async ({ page, lane }) => {
  await open(page, lane, 'en,fr,de', 'fr')
  await widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  const corner = widget(page).locator('.sy-map-corner')

  await expect(corner.locator('[data-sy-close-map]')).toBeVisible()
  await expect(languageButton(widget(page))).toHaveCount(1)
  await expect(languageButton(corner)).toHaveText(/FR$/)
})

test('over the full-width calendar its row carries it and Close map, and the corner hides', async ({
  page,
  lane,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, lane, 'en,fr,de', 'fr', '/calendar')
  await widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  const calendar = widget(page).locator('[data-vaul-drawer]')
  const close = calendar.getByRole('button', { name: en.countries.close_map })

  await expect(close).toBeVisible()
  await expect(languageButton(calendar)).toBeVisible()
  await expect(widget(page).locator('.sy-map-corner')).toBeHidden()

  await close.click()
  await expect(close).toHaveCount(0)
})

test('a page language the host did not list opens in the first listed one', async ({
  page,
  lane,
}) => {
  await open(page, lane, 'de,en', 'fr')
  await expect(languageButton(widget(page))).toHaveText(/DE$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'de')
})

test('a single language shows no button', async ({ page, lane }) => {
  await open(page, lane, 'fr', 'fr')
  await expect(widget(page).getByRole('search')).toBeVisible()
  await expect(languageButton(widget(page))).toHaveCount(0)
})
