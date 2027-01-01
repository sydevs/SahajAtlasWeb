import type { Locator, Page, Request } from '@playwright/test'

import { DECLARED_ENGLISH as en } from '../../src/config/translations'
import { sahajCloud } from '../../src/mocks/sahajcloud'

import { expect, hostPage, type Lane, rendered, test, widget, withScriptParams } from './fixtures'
import { LANE_API_ORIGIN } from './lane.mjs'

// A host listing several languages on the script's `locale` gets a language button, and the
// widget opens in the page's `<html lang>` only when the host listed it (`requestedLocale`).
// Each scenario was watched failing against the defect its name rules out.

/** The atlas config with three languages published, which an operator's `availableLocales` is. */
const PUBLISHED = { ...(sahajCloud.atlasConfig as object), availableLocales: ['en', 'fr', 'de'] }

/** The host page in `lang`, its script listing `locales`, with SahajCloud publishing three. */
const open = async (page: Page, lane: Lane, locales: string, lang: string, route?: string) => {
  await lane.answerSahajCloud('/globals/sy-atlas-config', { status: 200, json: PUBLISHED })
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
  // The marker still names the page's own language: a pick must not move the page SahajCloud
  // files under it (`pageLocale`).
  await expect(page.locator('html')).toHaveAttribute('data-sahaj-atlas-ready', /"locale":"fr"/)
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

// ── One download per wholesale read, in the language the page opens in (#740) ───────

/** The paths whose answer is a whole locale's worth of content, each fetched once per language. */
const WHOLESALE_PATHS = [
  '/api/events/geojson',
  '/api/regions',
  '/api/globals/sy-atlas-translations',
]

const isWholesale = (request: Request) => {
  const url = new URL(request.url())

  return url.origin === LANE_API_ORIGIN && WHOLESALE_PATHS.includes(url.pathname)
}

/** Every wholesale read the page makes, as `<path>?locale=<tag>`, sorted. */
const wholesaleReads = (page: Page) => {
  const reads: string[] = []

  page.on('request', (request) => {
    if (!isWholesale(request)) return

    const url = new URL(request.url())

    reads.push(`${url.pathname}?locale=${url.searchParams.get('locale')}`)
  })

  return { sorted: () => [...reads].sort() }
}

test('a page naming its language downloads the feed, the tree and the copy once each, in it', async ({
  page,
  lane,
}) => {
  const reads = wholesaleReads(page)
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))

  await lane.answerSahajCloud('/globals/sy-atlas-config', { status: 200, json: PUBLISHED })
  await withScriptParams(page, 'locale=en,fr,de')
  // ⚠ **The published languages and the copy are held until the interface has drawn.** Answered at
  // the lane's own speed they land before the lazy interface chunk, so a reader keyed on the
  // language whose copy has LANDED would already be right, and the scenario would prove nothing.
  await page.route(
    (url) => url.origin === LANE_API_ORIGIN && url.pathname.startsWith('/api/globals/sy-atlas-'),
    async (route) => {
      await released
      await route.fallback()
    },
  )
  const settled = rendered(page)

  await page.goto(`${hostPage('full-map.html')}?locale=de`)
  // The compiled English on an interface button: it has drawn, and its readers have run.
  await expect(
    widget(page).getByRole('button', { name: en.countries.expand_map, exact: true }),
  ).toBeVisible()
  release()
  await settled

  // Watched failing with `useLocale` back on `resolvedLanguage`, which read all of it in English
  // first (#740).
  expect(reads.sorted()).toEqual([
    '/api/events/geojson?locale=de',
    '/api/globals/sy-atlas-translations?locale=de',
    '/api/regions?locale=de',
  ])
  await expect(widgetLang(page)).toHaveAttribute('lang', 'de')
})

// ── A failed read leaves one language on the page, never two ────────────────────────

test('a page stays in its language when the published languages cannot be read', async ({
  page,
  lane,
}) => {
  const reads = wholesaleReads(page)
  const settled = rendered(page)

  await lane.answerSahajCloud('/globals/sy-atlas-config', { status: 403, json: { errors: [] } })
  // No `locale` on the script: the page's own language is all there is to go on.
  await withScriptParams(page, '', undefined, 'de-DE')
  await page.goto(hostPage('full-map.html'))
  await settled

  await expect(widgetLang(page)).toHaveAttribute('lang', 'de')
  expect(reads.sorted()).toEqual([
    '/api/events/geojson?locale=de',
    '/api/globals/sy-atlas-translations?locale=de',
    '/api/regions?locale=de',
  ])
  // SahajCloud is told the same, rather than to file a German page as an English one.
  await expect(page.locator('html')).toHaveAttribute('data-sahaj-atlas-ready', /"locale":"de"/)
})

test('a page whose copy cannot be read is English throughout, until its language is picked again', async ({
  page,
  lane,
}) => {
  const reads = wholesaleReads(page)
  const settled = rendered(page)
  const copyPath = '/globals/sy-atlas-translations'

  await lane.answerSahajCloud(copyPath, { status: 403, json: { errors: [] } })
  await open(page, lane, 'en,fr,de', 'de')
  await settled

  const button = languageButton(widget(page))

  await expect(button).toHaveText(/EN$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'en')
  await expect.poll(reads.sorted).toContain('/api/events/geojson?locale=en')

  await lane.answerSahajCloud(copyPath, { status: 200, json: sahajCloud.translations })
  await button.click()
  await page.getByRole('menuitemradio', { name: 'Deutsch' }).click()
  await expect(button).toHaveText(/DE$/)
  await expect(widgetLang(page)).toHaveAttribute('lang', 'de')
})
