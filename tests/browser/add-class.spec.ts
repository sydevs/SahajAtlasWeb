import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { atlasRoute, copy, expect, hostPage, rendered, test, widget } from './fixtures'

// The two ways into the add-a-class flow (#147): the map's button on a computer, and the row
// that ends every list. The flow opens as a panel over the page it was opened on, which stays.

const COUNTRY = 'United Kingdom'
const row = copy(en.submit.chrome.add_row_in, { place: COUNTRY })

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the map's button opens the flow over the place, and the X closes it back", async ({
    page,
  }) => {
    await page.goto(hostPage('full-map.html', '/gb'))

    const atlas = widget(page)
    const button = atlas.getByRole('button', { name: row, exact: true })

    await button.click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb/add')

    const panel = atlas.getByRole('dialog', { name: en.submit.chrome.title_add })

    // The Place step opens on its first question; the panel's own title is the step's heading.
    await expect(panel.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
    // The page it opened over is still the base sheet's.
    await expect(atlas.getByRole('heading', { name: COUNTRY, exact: true })).toBeVisible()
    await expect(button).toHaveCount(0)

    await panel.getByRole('button', { name: en.common.chrome.close }).click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb')
    await expect(button).toBeVisible()
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("has no map button, and the place's list ends with the way in", async ({ page }) => {
    await page.goto(hostPage('full-map.html', '/gb'))

    const atlas = widget(page)
    const link = atlas.getByRole('link', { name: new RegExp(`^${row}`) })

    await expect(link).toBeAttached()
    await expect(atlas.getByRole('button', { name: row, exact: true })).toHaveCount(0)

    await link.click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb/add')
    await expect(
      atlas
        .getByRole('dialog', { name: en.submit.chrome.title_add })
        .getByText(en.submit.where.type_label, { exact: true }),
    ).toBeVisible()
  })
})

// `docs/embedding.md` promises a `map=false` host ONE Mapbox request — this panel's address
// search, and only once a visitor types in it. Nothing but a browser holds either half: the
// geocoder is a custom element the views mount whatever `hasMap` says.
test.describe('on a map-less embed', () => {
  test('asks Mapbox nothing until a visitor types an address', async ({ page }) => {
    const mapbox: string[] = []
    const settled = rendered(page)

    page.on('request', (request) => {
      const { hostname } = new URL(request.url())

      if (hostname === 'mapbox.com' || hostname.endsWith('.mapbox.com')) mapbox.push(request.url())
    })
    await page.goto(hostPage('sidebar-mapless.html', '/add'))

    const atlas = widget(page)
    const address = atlas.getByPlaceholder(en.submit.where.address_placeholder)

    await expect(atlas.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
    await expect(address).toBeVisible()
    await expect(atlas.locator('canvas')).toHaveCount(0)
    await settled

    expect(mapbox, 'the panel opened without asking Mapbox anything').toEqual([])

    await address.fill('17 Ramsden Road')
    await expect(atlas.getByRole('option', { name: '17 Ramsden Road' })).toBeVisible()

    expect(
      mapbox.filter((url) => new URL(url).pathname.startsWith('/search/geocode/')),
      'the address search is what reached Mapbox',
    ).not.toEqual([])
    expect([...new Set(mapbox.map((url) => new URL(url).hostname))]).toEqual(['api.mapbox.com'])
  })
})
