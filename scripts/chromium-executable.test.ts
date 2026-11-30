import { describe, expect, it } from 'vitest'

import { DEFAULT_BROWSERS_PATH, chromiumExecutablePath } from './_chromium-executable.mjs'

/** A machine holding every path, so an override that is ignored returns the fallback instead. */
const everything = () => true

/** A machine holding none, which is what a developer's laptop and a CI runner both look like. */
const nothing = () => false

const only = (wanted: string) => (path: string) => path === wanted

describe('chromiumExecutablePath', () => {
  it('prefers the override, so a browser nobody asked for cannot displace it', () => {
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/chosen/chrome' }, everything),
    ).toBe('/chosen/chrome')
  })

  it('keeps the override where it points at nothing, so a wrong value fails loudly', () => {
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/chosen/chrome' }, nothing),
    ).toBe('/chosen/chrome')
  })

  it('ignores an empty override, which a shell exports as readily as none at all', () => {
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '' }, nothing),
    ).toBeUndefined()
  })

  it('falls back to the unversioned browser an image installs', () => {
    const chromium = `${DEFAULT_BROWSERS_PATH}/chromium`

    expect(chromiumExecutablePath({}, only(chromium))).toBe(chromium)
  })

  it('looks where the image says its browsers are', () => {
    const env = { PLAYWRIGHT_BROWSERS_PATH: '/elsewhere' }

    expect(chromiumExecutablePath(env, only('/elsewhere/chromium'))).toBe('/elsewhere/chromium')
  })

  // The browser a CI runner installs sits under `chromium-<revision>/`, with no unversioned link
  // beside it, so this is the branch that leaves CI launching exactly what it did before.
  it('leaves Playwright to resolve the revision it downloaded', () => {
    expect(chromiumExecutablePath({}, nothing)).toBeUndefined()
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_BROWSERS_PATH: '/elsewhere' }, nothing),
    ).toBeUndefined()
  })
})
