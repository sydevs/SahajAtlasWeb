import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useViewerCountry } from './use-viewer-country'

const ipCountry = vi.hoisted(() => ({ current: undefined as string | undefined }))

// zustand answers a server render from its INITIAL state (`getInitialState`), so the real store
// cannot be moved under `renderToStaticMarkup`. The hook reads it through one selector, which is
// the seam.
vi.mock('@/config/store', () => ({
  useApproxLocation: (select: (state: { location: { countryCode?: string } | null }) => unknown) =>
    select({ location: ipCountry.current ? { countryCode: ipCountry.current } : null }),
}))

const Probe = () => createElement('i', null, useViewerCountry() ?? 'none')

const viewerCountry = (): string =>
  renderToStaticMarkup(createElement(Probe)).replace(/<\/?i>/g, '')

const browserSpeaks = (...languages: string[]): void => {
  vi.stubGlobal('navigator', { languages })
}

afterEach(() => {
  ipCountry.current = undefined
  vi.unstubAllGlobals()
})

describe('useViewerCountry', () => {
  it("prefers the approximate location's country", () => {
    ipCountry.current = 'CZ'
    browserSpeaks('pt-BR')

    expect(viewerCountry()).toBe('CZ')
  })

  // Most of our locales are language-only, so the active locale's own subtag answered almost
  // never and left a visitor countryless until the IP lookup landed.
  it("falls back to the browser's own region", () => {
    browserSpeaks('pt-BR', 'en-US')

    expect(viewerCountry()).toBe('BR')
  })

  it('ignores a region that is not a country', () => {
    browserSpeaks('es-419')

    expect(viewerCountry()).toBe('none')
  })

  it('has no country where the browser names no language', () => {
    browserSpeaks()

    expect(viewerCountry()).toBe('none')
  })
})
