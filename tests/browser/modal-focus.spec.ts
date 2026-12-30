import type { Page } from '@playwright/test'

import a11y from '../../src/config/a11y/en.json' with { type: 'json' }
import { DECLARED_ENGLISH as en } from '../../src/config/translations'
import { mockEventImages } from '../../src/mocks/events'
import { SAHAJCLOUD_EVENT } from '../../src/mocks/sahajcloud'

import { expect, hostPage, test, widget } from './fixtures'

// A modal's focus trap inside the widget's shadow root, which Radix reads across only through our
// patch (#236, `src/components/AGENTS.md`). Every modal shares that one trap. The photo lightbox
// stands for them: three controls that never change, and no map to wait for.

/** Opens the class's first photo, and hands back the lightbox's controls in Tab order. */
async function openLightbox(page: Page) {
  await page.goto(hostPage('classic-head.html', SAHAJCLOUD_EVENT.path))

  const atlas = widget(page)
  const control = (name: string) => atlas.getByRole('button', { name, exact: true })

  await control(mockEventImages[0].alt!).click()
  await expect(atlas.getByRole('dialog')).toBeFocused()

  const inDialog = (name: string) =>
    atlas.getByRole('dialog').getByRole('button', { name, exact: true })

  return [en.common.chrome.close, a11y.event.previous_photo, a11y.event.next_photo].map(inDialog)
}

// Watched failing with the patch gone: Tab leaves the last control for the host's page, so the
// first one never comes round again.
test('Tab and Shift+Tab go round inside an open modal', async ({ page }) => {
  const [close, previous, next] = await openLightbox(page)

  for (const stop of [close, previous, next, close]) {
    await page.keyboard.press('Tab')
    await expect(stop).toBeFocused()
  }

  for (const stop of [next, previous, close, next]) {
    await page.keyboard.press('Shift+Tab')
    await expect(stop).toBeFocused()
  }
})

// What the patch's `focusout` exemption is for. Without it the trap sends focus to the last control
// it recorded, and it records one only as focus comes in from the host's page. ⚠ So the first round
// passes either way, and the second is the one watched failing: it landed on Close.
test("closing the host page's own popup returns focus to the control it was taken from", async ({
  page,
}) => {
  const [close, previous] = await openLightbox(page)
  const popup = page.locator('#host-popup')

  await page.evaluate(() =>
    document.body.insertAdjacentHTML(
      'beforeend',
      '<dialog id="host-popup"><form method="dialog"><button>No thanks</button></form></dialog>',
    ),
  )

  for (const stop of [close, previous]) {
    await page.keyboard.press('Tab')
    await expect(stop).toBeFocused()

    await popup.evaluate((dialog: HTMLDialogElement) => dialog.showModal())
    await expect(popup.locator('button')).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(popup).toBeHidden()
    await expect(stop).toBeFocused()
  }
})
