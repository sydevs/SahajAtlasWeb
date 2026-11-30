/**
 * The Chromium the two browser lanes launch — `playwright.config.ts` and `check-a11y.mjs` — so
 * one answer serves both (#557). `docs/testing.md` § "Which Chromium both lanes launch" carries
 * the order, what it cost before, and which branch a CI runner takes.
 */

import { statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The executable to launch, or `undefined` to let Playwright resolve the one it downloaded.
 *
 * ⚠ **An `executablePath` overrides `channel: 'chromium'` outright**, so what this returns has to
 * be the full browser and not the headless shell beside it. An image names what it installed as
 * plain `chromium`, without the revision the pin asks for — a name Playwright never writes, which
 * is why a file is required rather than any entry sitting there.
 *
 * `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` wins even when it points at nothing: a value somebody set
 * has to fail loudly rather than be swapped for a browser they did not ask for.
 *
 * ⚠ `PLAYWRIGHT_BROWSERS_PATH` is read as a directory to look in, nothing more. Playwright reads
 * `0` and a relative value its own way (`registryDirectory`), and this does not. `/opt/pw-browsers`
 * stands in where an image sets no such variable — ⚠ not Playwright's own default root, which is
 * `~/.cache/ms-playwright`.
 *
 * @param {Record<string, string | undefined>} [env]
 * @param {(path: string) => boolean} [isFile]
 * @returns {string | undefined}
 */
export function chromiumExecutablePath(
  env = process.env,
  isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false,
) {
  if (env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) return env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH

  const preinstalled = join(env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers', 'chromium')

  return isFile(preinstalled) ? preinstalled : undefined
}
