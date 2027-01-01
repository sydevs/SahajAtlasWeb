import a11y from '../../src/config/a11y/en.json' with { type: 'json' }
import { DECLARED_ENGLISH as en } from '../../src/config/translations'
import { sahajCloud } from '../../src/mocks/sahajcloud'

import { LANE_ORIGIN, MAPBOX_CHUNK, expect, hostPage, rendered, test, widget } from './fixtures'

// How the widget comes up on each kind of host page: the shapes `scripts/serve-embed-review.mjs`
// keeps because each one has produced a bug.

const UNITED_KINGDOM = /United Kingdom/

test('a full-page map embed boots, lists the countries and draws its map', async ({ page }) => {
  const styles: string[] = []

  page.on('request', (request) => {
    if (request.url().startsWith('https://api.mapbox.com/styles/v1/')) styles.push(request.url())
  })
  await page.goto(hostPage('full-map.html'))

  const atlas = widget(page)

  // The panel's own title, beside the dialog's screen-reader name of the same words.
  await expect(
    atlas.getByRole('heading', { name: en.countries.title }).and(atlas.locator(':not(.sr-only)')),
  ).toBeVisible()
  await expect(atlas.getByRole('link', { name: UNITED_KINGDOM })).toBeVisible()

  // The style is the map's first request, so it proves mapbox-gl constructed a map, and the
  // context proves WebGL came up under it rather than the map failing over to an error screen.
  await expect
    .poll(() => styles.length, { message: 'the map asked for its style' })
    .toBeGreaterThan(0)

  const canvas = atlas.locator('canvas.mapboxgl-canvas')

  await expect(canvas).toBeVisible()
  expect(
    await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext('webgl2')

      return Boolean(gl && !gl.isContextLost() && gl.drawingBufferWidth > 0)
    }),
  ).toBe(true)
})

test.describe('a map-less embed', () => {
  test('renders the list and draws no map', async ({ page }) => {
    const requests: string[] = []
    const settled = rendered(page)

    page.on('request', (request) => requests.push(request.url()))
    await page.goto(hostPage('sidebar-mapless.html'))

    const atlas = widget(page)

    await expect(atlas.getByRole('link', { name: UNITED_KINGDOM })).toBeVisible()
    await settled
    await expect(atlas.locator('canvas')).toHaveCount(0)
    // `docs/embedding.md`'s promise for `map=false`: no Mapbox origin for the atlas itself.
    // The one request it allows is the add-a-class panel's address search, which no screen
    // here opens — `add-class.spec.ts` holds that half.
    expect(requests.filter((url) => new URL(url).hostname.endsWith('mapbox.com'))).toEqual([])
  })

  // The 1.9 MB library must not be downloaded by an embed that draws no map. Only the map's first
  // render starts it (`loadMapLib`, #445), so nothing at module scope may import mapbox-gl again
  // — `FullInterface` imports `Mapbox.tsx` whatever `hasMap` says.
  test('never fetches the mapbox-gl chunk', async ({ page }) => {
    const chunks: string[] = []
    const settled = rendered(page)

    page.on('request', (request) => {
      if (MAPBOX_CHUNK.test(request.url())) chunks.push(request.url())
    })
    await page.goto(hostPage('sidebar-mapless.html'))
    await expect(widget(page).getByRole('link', { name: UNITED_KINGDOM })).toBeVisible()
    await settled

    expect(chunks).toEqual([])
  })
})

// Every embed opens inline, whatever box its host gave it: the host's 520px height gives way to
// the content's, and the map opens over the page only when asked for.
test('a sized slot opens inline, grows to its content, and expands the map on request', async ({
  page,
}) => {
  await page.goto(hostPage('sidebar-map.html'))

  const atlas = widget(page)

  await expect(atlas.getByRole('link', { name: UNITED_KINGDOM })).toBeVisible()
  // The host page's own `h1` titles the view the widget opens on, so the widget draws none there.
  await expect(atlas.getByRole('heading', { name: en.countries.title, exact: true })).toHaveCount(0)
  await expect(atlas.getByRole('dialog')).toHaveCount(0)
  await expect
    .poll(() => page.locator('sahaj-atlas').evaluate((element) => element.clientHeight))
    .toBeGreaterThan(520)

  await atlas.getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  // The map's own dialog, named apart from the panel it holds (#560) — which carries the page's
  // name, so locating it by that would find the panel instead.
  const expanded = atlas.getByRole('dialog', { name: a11y.common.expanded_map, exact: true })

  await expect(expanded).toBeVisible()
  // In the map's top-right corner, which Mapbox's own control placement holds.
  await expanded
    .locator('.mapboxgl-ctrl-top-right')
    .getByRole('button', { name: en.countries.close_map, exact: true })
    .click()
  await expect(expanded).toHaveCount(0)

  // Anywhere else, the widget's heading names the place, a level under the host's.
  await atlas.getByRole('link', { name: UNITED_KINGDOM }).click()
  await expect(atlas.getByRole('heading', { level: 2, name: UNITED_KINGDOM }).first()).toBeVisible()
})

// The corner is the close button's alone, so the filter buttons centre on the map the panel leaves.
test('the expanded map centres its filter buttons and keeps Clear from moving them', async ({
  page,
}) => {
  await page.goto(hostPage('sidebar-map.html'))

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.countries.expand_map, exact: true }).click()

  const expanded = atlas.getByRole('dialog', { name: a11y.common.expanded_map, exact: true })
  const panel = atlas.getByRole('dialog', { name: en.countries.title, exact: true })
  const row = expanded.getByRole('group', { name: en.filters.chrome.title, exact: true })
  const close = expanded.getByRole('button', { name: en.countries.close_map, exact: true })
  const online = row.getByRole('button', { name: en.common.format.online, exact: true })

  await expect(row).toBeVisible()

  const [map, side, buttons, corner] = await Promise.all(
    [expanded, panel, row, close].map(async (l) => (await l.boundingBox())!),
  )
  const middle = (side.x + side.width + map.x + map.width) / 2

  expect(Math.abs(buttons.x + buttons.width / 2 - middle)).toBeLessThan(2)
  expect(buttons.x + buttons.width).toBeLessThan(corner.x)

  const before = (await online.boundingBox())!

  await online.click()

  const clear = row.getByRole('button', { name: en.filters.chrome.clear })

  await expect(clear).toBeVisible()
  expect((await online.boundingBox())!.x).toBe(before.x)

  // Near the narrowest map beside the panel, the buttons fill their row: Clear, hanging off its
  // start, stays off the panel.
  await page.setViewportSize({ width: 800, height: 720 })
  await expect.poll(async () => (await expanded.boundingBox())!.width).toBe(800)
  expect((await clear.boundingBox())!.x).toBeGreaterThanOrEqual(
    (await panel.boundingBox())!.x + side.width,
  )
})

// Too narrow to browse in: the way to a map that fits, and the box on the readiness marker, where
// SahajCloud's verifier reads it. The host's own `h1` titles the view, so the widget's heading
// stays out of it.
test('a box too small for the atlas shows "Expand map" alone', async ({ page }) => {
  await page.goto(hostPage('too-narrow.html'))

  const atlas = widget(page)
  const expand = atlas.getByRole('button', { name: en.countries.expand_map, exact: true })

  await expect(expand).toBeVisible()
  await expect(atlas.getByRole('heading', { name: en.countries.title, exact: true })).toHaveCount(0)
  await expect(atlas.getByRole('link', { name: UNITED_KINGDOM })).toHaveCount(0)
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(document.documentElement.dataset.sahajAtlasReady ?? '{}').tooSmall,
      ),
    )
    .toEqual({ width: 220, height: expect.any(Number) })

  await expand.click()

  // The map's own dialog, named apart from the panel it holds (#560) — which carries the page's
  // name, so locating it by that would find the panel instead.
  const expanded = atlas.getByRole('dialog', { name: a11y.common.expanded_map, exact: true })

  await expect(expanded).toBeVisible()
  await expect(expanded.getByRole('link', { name: UNITED_KINGDOM })).toBeVisible()
})

// A narrow inline column opens the calendar at the near-full stop a phone sheet takes, but it covers
// no map: the inline map keeps its corner, and with it Mapbox's credits.
test('a narrow inline calendar leaves the map its credits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(hostPage('full-map.html', '/calendar'))

  const atlas = widget(page)

  // The view's own switch, not a heading: the loading chrome's "Calendar" heading is gone once the
  // view has arrived, and only then has the column taken its stop.
  await expect(atlas.getByRole('radiogroup', { name: en.calendar.title, exact: true })).toBeVisible(
    {
      timeout: 15_000,
    },
  )
  // The corner, not the credits button: the lane's fixture style credits nobody, so Mapbox draws
  // none. What a tall stop would do is hide the whole corner (`useMapCorner().hidden`).
  await expect(atlas.locator('.sy-map-corner')).toHaveCSS('visibility', 'visible')
})

// WeMeditate's own atlas page never scrolls: its shell clips whatever grows past it. So the widget
// keeps the box it was given and scrolls inside it, and its last row stays reachable.
test('a shell that never scrolls keeps the atlas in its box, scrolling inside', async ({
  page,
}) => {
  await page.goto(hostPage('app-shell.html'))

  const atlas = widget(page)

  await expect(atlas.getByRole('link', { name: UNITED_KINGDOM })).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() => {
        const host = document.querySelector('sahaj-atlas')!

        return host.clientHeight - host.parentElement!.clientHeight
      }),
    )
    .toBe(0)

  const last = atlas.getByRole('link').last()

  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport()
})

// Expanded, the map's dialog holds the panel's, which carries the widget's own name. Two nested
// dialogs with one name cannot be told apart (#533).
test('the expanded map and the panel inside it are named apart', async ({ page }) => {
  await page.goto(hostPage('sidebar-map.html'))

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.countries.expand_map }).click()
  await expect(
    atlas.getByRole('dialog', { name: a11y.common.expanded_map, exact: true }),
  ).toBeVisible()
  await expect(atlas.getByRole('dialog', { name: en.countries.title, exact: true })).toHaveCount(1)
})

// The page's rules are aimed at every button, div and span, at `!important` and above zero
// specificity. Since #236 the widget renders in a shadow root, which no host selector reaches.
test('hostile host CSS does not restyle the widget', async ({ page }) => {
  await page.goto(hostPage('hostile-css.html'))

  const filters = widget(page).getByRole('button', { name: en.filters.chrome.title })
  // A row's label carries no letter-spacing of its own, so only the baseline can hold it.
  const row = widget(page).getByRole('link', { name: UNITED_KINGDOM })

  await expect(filters).toBeVisible()

  // The control: the host's own button wears the page's rules, so they are live on this page.
  const hostButton = page.getByRole('button', { name: 'a host button' })

  await expect(hostButton).toHaveCSS('border-top-style', 'dashed')
  await expect(hostButton).toHaveCSS('background-color', 'rgb(255, 0, 255)')
  await expect(filters).not.toHaveCSS('border-top-style', 'dashed')
  await expect(filters).not.toHaveCSS('background-color', 'rgb(255, 0, 255)')
  // Inherited properties do cross the boundary, from the host's `div` around the element, so
  // this one holds only because the widget's own baseline resets it.
  await expect(row).toHaveCSS('letter-spacing', 'normal')
  await expect(filters).toHaveCSS('letter-spacing', 'normal')
})

// A site names its map's other languages in its own `<head>` and on the script (#691), and the
// report carries them reduced: no query string, no other site, no `x-default`, each page once.
test('the report names the translations the host page names', async ({ page, lane }) => {
  await lane.answerSahajCloud('/globals/sy-atlas-config', {
    status: 200,
    json: { ...(sahajCloud.atlasConfig as object), availableLocales: ['en', 'fr', 'de', 'nl'] },
  })

  const report = page.waitForRequest((request) => request.url().includes('/api/clients/report'))

  await page.goto(hostPage('translations.html'))

  expect((await report).postDataJSON().alternates).toEqual([
    { locale: 'nl', origin: LANE_ORIGIN, pathname: '/nl/kaart' },
    { locale: 'fr', origin: LANE_ORIGIN, pathname: '/fr/carte' },
    { locale: 'de', origin: LANE_ORIGIN, pathname: '/de/karte' },
  ])
})
