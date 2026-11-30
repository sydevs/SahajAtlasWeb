/**
 * The Chromium the two browser lanes launch — `playwright.config.ts` and `check-a11y.mjs` — so
 * one answer serves both (#557).
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Where a preinstalled image puts its browsers when it names no `PLAYWRIGHT_BROWSERS_PATH`. */
export const DEFAULT_BROWSERS_PATH = '/opt/pw-browsers'

/**
 * The executable to launch, or `undefined` to let Playwright resolve the one it downloaded.
 *
 * ⚠ **An image preinstalls one Chromium revision, and the pinned Playwright asks for its own.**
 * So `channel: 'chromium'` resolves `chromium-<revision>/` under `PLAYWRIGHT_BROWSERS_PATH`,
 * finds nothing, and every run needing a browser dies before its first scenario — 22 loop
 * sessions over five days, each after paying for a build. The unversioned `chromium` beside it
 * is the image's own name for what it did install. A CI runner has no such link, having
 * installed the pinned revision, so it resolves as before.
 *
 * `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` wins even when it points at nothing: a value somebody
 * set has to fail loudly rather than be swapped for a browser they did not ask for.
 *
 * @param {Record<string, string | undefined>} [env]
 * @param {(path: string) => boolean} [exists]
 * @returns {string | undefined}
 */
export function chromiumExecutablePath(env = process.env, exists = existsSync) {
  if (env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) return env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH

  const preinstalled = join(env.PLAYWRIGHT_BROWSERS_PATH || DEFAULT_BROWSERS_PATH, 'chromium')

  return exists(preinstalled) ? preinstalled : undefined
}
