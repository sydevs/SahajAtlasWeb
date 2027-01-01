import type { TFunction } from 'i18next'

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { ShowMapButton } from './ShowMapButton'

vi.mock('@/hooks/use-locale', async () =>
  (await import('@/test-support/mock-locale')).mockLocale({
    t: ((key: string) => key) as TFunction,
  }),
)

describe('ShowMapButton', () => {
  it('floats fixed at the bottom middle, mirrored for a right-to-left page', () => {
    const html = renderToStaticMarkup(<ShowMapButton onClick={() => {}} />)

    for (const token of ['fixed', 'start-1/2', '-translate-x-1/2', 'rtl:translate-x-1/2']) {
      expect(html).toContain(token)
    }
    expect(html).toContain('countries.show_map')
  })

  it("sticks in the column's flow inline, so it stops where the column ends", () => {
    const html = renderToStaticMarkup(<ShowMapButton sticky onClick={() => {}} />)

    expect(html).toMatch(/^<div class="[^"]*\bsticky\b/)
    expect(html).not.toContain('fixed')
  })
})
