import a11y from '../../src/config/a11y/en.json' with { type: 'json' }
import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { atlasRoute, copy, expect, hostPage, test, widget } from './fixtures'

// The two ways into the add-a-class flow (#147): the row that ends every list, and the expanded
// map's button on a computer. Inline, the flow takes the page's place in the column; over the
// expanded map it opens as a panel over the page, which stays.

const COUNTRY = 'United Kingdom'
const row = copy(en.submit.chrome.add_row_in, { place: COUNTRY })
const backTo = copy(en.common.chrome.back_to, { title: COUNTRY })

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("inline, the place's row opens the flow in the column, and Back returns to the place", async ({
    page,
  }) => {
    await page.goto(hostPage('full-map.html', '/gb'))

    const atlas = widget(page)

    // The inline map carries no button of its own: the list's row is the way in.
    await expect(atlas.getByRole('link', { name: new RegExp(`^${row}`) })).toBeAttached()
    await expect(atlas.getByRole('button', { name: row, exact: true })).toHaveCount(0)

    await atlas.getByRole('link', { name: new RegExp(`^${row}`) }).click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb/add')

    // In the column itself, not a panel over it.
    await expect(atlas.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
    await expect(atlas.getByRole('dialog', { name: en.submit.chrome.title_add })).toHaveCount(0)

    await atlas.getByRole('button', { name: backTo, exact: true }).click()
    await expect.poll(() => atlasRoute(page)).toBe('/gb')
  })

  test("the expanded map's button opens the flow over the place, and the X closes it back", async ({
    page,
  }) => {
    await page.goto(hostPage('full-map.html', '/gb'))
    await widget(page).getByRole('button', { name: en.common.map.expand, exact: true }).click()

    const atlas = widget(page).getByRole('dialog', { name: a11y.common.expanded_map, exact: true })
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
    await expect(atlas.getByText(en.submit.where.type_label, { exact: true })).toBeVisible()
  })
})
