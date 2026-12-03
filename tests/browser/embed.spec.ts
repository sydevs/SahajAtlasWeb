import a11y from '../../src/config/a11y/en.json' with { type: 'json' }
import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { MAPBOX_CHUNK, expect, hostPage, rendered, test, widget } from './fixtures'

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
  // — `FullInterface` imports `Map.tsx` whatever `hasMap` says.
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

// The slot is 300px wide, under the interface's floor, so the widget renders its card instead,
// and a collapsed card must cost the host nothing it has not asked for yet (#161).
test('a slot too small for any layout renders the compact card', async ({ page }) => {
  const requests: string[] = []
  const settled = rendered(page)

  page.on('request', (request) => requests.push(request.url()))
  await page.goto(hostPage('sidebar-map.html'))

  const atlas = widget(page)

  await expect(atlas.getByRole('button', { name: en.common.map.expand })).toBeVisible()
  await settled
  await expect(atlas.getByRole('dialog')).toHaveCount(0)
  await expect(atlas.getByRole('link', { name: UNITED_KINGDOM })).toHaveCount(0)
  await expect(atlas.locator('canvas')).toHaveCount(0)
  expect(requests.filter((url) => MAPBOX_CHUNK.test(url))).toEqual([])
})

// Expanded, the card's dialog holds the panel's, which carries the widget's own name. Two nested
// dialogs with one name cannot be told apart (#533).
test('the expanded card and the panel inside it are named apart', async ({ page }) => {
  await page.goto(hostPage('sidebar-map.html'))

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.common.map.expand }).click()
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
  const heading = widget(page)
    .getByRole('heading', { name: en.countries.title })
    .and(widget(page).locator(':not(.sr-only)'))

  await expect(filters).toBeVisible()

  // The control: the host's own button wears the page's rules, so they are live on this page.
  const hostButton = page.getByRole('button', { name: 'a host button' })

  await expect(hostButton).toHaveCSS('border-top-style', 'dashed')
  await expect(hostButton).toHaveCSS('background-color', 'rgb(255, 0, 255)')
  await expect(filters).not.toHaveCSS('border-top-style', 'dashed')
  await expect(filters).not.toHaveCSS('background-color', 'rgb(255, 0, 255)')
  // Inherited properties do cross the boundary, from the host's `div` around the element, so
  // this one holds only because the widget's own baseline resets it. The title's own type scale
  // sets a tracking of its own; what must not reach it is the host's 6px.
  await expect(heading).not.toHaveCSS('letter-spacing', '6px')
  await expect(filters).toHaveCSS('letter-spacing', 'normal')
})
