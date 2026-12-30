import { describe, it, expect } from 'vitest'

import { Spinner } from '.'

import { renderWithI18n } from '@/test-support/render-with-i18n'

// Node-only SSR assertions (see `docs/testing.md`). The subject is the
// atom's screen-reader name, which comes from `common.a11y.loading`.

describe('Spinner screen-reader text', () => {
  it('speaks the translated name', () => {
    const html = renderWithI18n(<Spinner />)

    expect(html).toContain('<span class="sr-only">Loading…</span>')
  })

  it('keeps the live region around the one spinning glyph', () => {
    const html = renderWithI18n(<Spinner />)

    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('animate-spin')
  })
})
