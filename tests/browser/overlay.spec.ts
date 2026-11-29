import a11y from '../../src/config/a11y/en.json' with { type: 'json' }

import { expect, hostPage, test, widget } from './fixtures'

/**
 * A contained map's menus are bounded by the frame, and only a browser says so.
 *
 * `src/lib/overlay.popper.test.ts` counts the `frameCollision()` spreads against the surfaces
 * that need one. It cannot say whether the boundary REACHES Radix — the helper reads
 * `frameElement()`, which a frame publishes in a callback ref at runtime, so a boundary that
 * silently resolved to `null` would spell identically and clip identically to no boundary at all.
 *
 * The settings cog is the menu with two surfaces, and its submenus are where this went wrong: one
 * carried the boundary and the other did not (#491), so both are read here.
 */

test.use({ viewport: { width: 1100, height: 700 } })

test('a contained map bounds both of the cog submenus by the frame', async ({ page }) => {
  await page.goto(hostPage('contained-map.html'))

  const atlas = widget(page)
  const frame = atlas.locator('[data-sy-frame]').first()

  await expect(frame).toBeVisible()
  // Scroll the frame's bottom past the window's, which is what makes the two boundaries differ.
  await page.evaluate(() => window.scrollBy(0, 120))

  const cog = atlas.getByRole('button', { name: a11y.common.settings }).first()

  await cog.click()

  const rows = atlas.getByRole('menuitem')
  const viewport = page.viewportSize()!

  for (const row of [rows.first(), rows.nth(1)]) {
    const name = (await row.textContent()) ?? ''

    await row.hover()

    const submenu = atlas.locator('[data-radix-menu-content]').last()

    await expect(submenu).toBeVisible()

    // Radix clamps this to the room left inside its collision boundary, so it is the one reading
    // that tells a real boundary from a missing one. Measured on the 640px frame in this page:
    // 575px bounded, against the window's full 700px with no boundary at all.
    const room = await submenu.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node).getPropertyValue('--radix-popper-available-height')),
    )

    expect(room, name).toBeGreaterThan(0)
    expect(room, name).toBeLessThan(viewport.height)
  }
})
