import { describe, it, expect } from 'vitest'

import { Chip } from '.'

import { renderWithI18n } from '@/test-support/render-with-i18n'

// Node-only SSR assertions (see `docs/testing.md`). A focus ring is a
// class string, so this is exactly the kind of thing the SSR lane can pin.
// It is worth pinning, because the failure mode is invisible. The button
// still works. It just stops showing keyboard users where they are.

describe('Chip close button focus', () => {
  it('draws the app-standard focus ring, not only an opacity change', () => {
    // Opacity is also what hover does. So on a chip the pointer happens to
    // rest on, the opacity lift told a keyboard user nothing (issue #102).
    const html = renderWithI18n(<Chip onClose={() => {}}>Weekly</Chip>)

    expect(html.match(/<button[^>]*>/)?.[0]).toContain('focus-ring')
  })

  it('still pairs the close button with its accessible name', () => {
    const html = renderWithI18n(<Chip onClose={() => {}}>Weekly</Chip>)

    expect(html).toContain('aria-label="Remove Weekly"')
    expect(html).toContain('type="button"')
  })

  it('gives the 12px close button a 44px tap area on touch screens', () => {
    const html = renderWithI18n(<Chip onClose={() => {}}>Weekly</Chip>)
    const button = html.match(/<button[^>]*>/)?.[0] ?? ''

    expect(button).toContain('touch-target')
    expect(button).toContain('relative')
  })

  it('draws the 12px glyph in the dismiss button', () => {
    const html = renderWithI18n(<Chip onClose={() => {}}>Weekly</Chip>)

    expect(html).toContain('text-[12px]')
  })

  it('renders no close button when there is nothing to close', () => {
    const html = renderWithI18n(<Chip>Weekly</Chip>)

    expect(html).not.toContain('<button')
  })
})
