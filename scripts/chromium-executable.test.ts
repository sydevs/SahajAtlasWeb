import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { chromiumExecutablePath } from './_chromium-executable.mjs'

const everyFile = () => true
const noFile = () => false
const only = (wanted: string) => (path: string) => path === wanted

describe('chromiumExecutablePath', () => {
  it('prefers the override, so a browser nobody asked for cannot displace it', () => {
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/chosen/chrome' }, everyFile),
    ).toBe('/chosen/chrome')
  })

  it('keeps the override where it points at nothing, so a wrong value fails loudly', () => {
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/chosen/chrome' }, noFile),
    ).toBe('/chosen/chrome')
  })

  it('ignores an empty override, which a shell exports as readily as none at all', () => {
    expect(
      chromiumExecutablePath({ PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '' }, noFile),
    ).toBeUndefined()
  })

  it('falls back to the unversioned browser an image installs', () => {
    expect(chromiumExecutablePath({}, only('/opt/pw-browsers/chromium'))).toBe(
      '/opt/pw-browsers/chromium',
    )
  })

  it('looks where the image says its browsers are', () => {
    const env = { PLAYWRIGHT_BROWSERS_PATH: '/elsewhere' }

    expect(chromiumExecutablePath(env, only('/elsewhere/chromium'))).toBe('/elsewhere/chromium')
  })

  it('leaves Playwright to resolve the revision it downloaded', () => {
    expect(chromiumExecutablePath({}, noFile)).toBeUndefined()
  })
})

// The probe above is injected, so it is blind to the one thing the real one decides: an image is
// free to lay its browsers out as `chromium/chrome-linux64/chrome`, and a directory handed to
// Playwright as an executable fails at spawn rather than falling through to the pinned browser.
describe('the probe it uses by default', () => {
  let root: string

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'chromium-executable-'))
  })

  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('passes over a directory of that name', () => {
    mkdirSync(join(root, 'chromium'), { recursive: true })

    expect(chromiumExecutablePath({ PLAYWRIGHT_BROWSERS_PATH: root })).toBeUndefined()
  })

  it('takes a file of that name', () => {
    const browsers = mkdtempSync(join(root, 'with-file-'))

    writeFileSync(join(browsers, 'chromium'), '')

    expect(chromiumExecutablePath({ PLAYWRIGHT_BROWSERS_PATH: browsers })).toBe(
      join(browsers, 'chromium'),
    )
  })
})
