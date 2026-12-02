import a11y from '../../src/config/a11y/en.json' with { type: 'json' }
import { DECLARED_ENGLISH as en } from '../../src/config/translations'

import { expect, hostPage, test, widget } from './fixtures'

/**
 * The expanded map's menus are bounded by its frame, and only a browser says so.
 *
 * `src/lib/overlay.popper.test.ts` checks that every popper surface in the source carries
 * `frameCollision()`. It cannot say whether the boundary REACHES Radix — the helper reads
 * `frameElement()`, which a frame publishes in a callback ref at runtime, so a boundary that
 * silently resolved to `null` would spell identically and clip identically to no boundary at all.
 *
 * The settings cog is the menu with two submenus, and they are where this went wrong: one carried
 * the boundary and the other did not (#491), so both are read here.
 */

test.use({ viewport: { width: 1100, height: 700 } })

test('the expanded map bounds both of the cog submenus by its frame', async ({ page }) => {
  await page.goto(hostPage('contained-map.html'))

  const atlas = widget(page)

  await atlas.getByRole('button', { name: en.common.map.expand, exact: true }).click()

  // The expanded map is the one frame: it starts below the page's sticky header, so its bottom is
  // the window's and its top is not, which is what makes the two boundaries differ.
  const frame = atlas.locator('[data-sy-frame]')

  await expect(frame).toBeVisible()

  const cog = frame.getByRole('button', { name: a11y.common.settings })

  await cog.click()

  const rows = atlas.getByRole('menuitem')
  const viewport = page.viewportSize()!

  for (const row of [rows.first(), rows.nth(1)]) {
    const name = (await row.textContent()) ?? ''
    // ⚠ Each submenu is reached through its own trigger's id, never by position. Radix opens a
    // submenu on a 100ms hover timer and leaves the previous one mounted, so the newest
    // `[data-radix-menu-content]` is the ROOT menu until the timer fires and the wrong submenu
    // after that — and both of those carry a boundary of their own, so either read passes while
    // saying nothing about the surface under test.
    const id = await row.getAttribute('id')

    await row.hover()

    const submenu = atlas.locator(`[data-radix-menu-content][aria-labelledby="${id}"]`)

    await expect(submenu, name).toBeVisible()

    // Radix clamps this to the room left inside its collision boundary, so it is the one reading
    // that tells a real boundary from a missing one: bounded, it is under the window's 700px by
    // at least the header the frame starts below.
    const room = await submenu.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node).getPropertyValue('--radix-popper-available-height')),
    )

    expect(room, name).toBeGreaterThan(0)
    expect(room, name).toBeLessThan(viewport.height)
  }
})
