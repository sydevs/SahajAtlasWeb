import { Check } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { Alert } from '.'

import { renderWithI18n } from '@/test-support/render-with-i18n'

describe('Alert', () => {
  it('draws its icon through Glyph at 20px', () => {
    const html = renderWithI18n(<Alert icon={Check} title="Saved" />)

    expect(html).toMatch(
      /<svg[^>]*text-\[20px\][^>]*data-icon=""|<svg[^>]*data-icon=""[^>]*text-\[20px\]/,
    )
  })

  it('draws a named 14px dismiss button only when it can be dismissed', () => {
    const html = renderWithI18n(<Alert title="Saved" onClose={() => {}} />)
    const tag = html.match(/<button[^>]*>/)?.[0] ?? ''

    expect(tag).toContain('aria-label="Close"')
    expect(tag).toContain('touch-target')
    expect(html).toContain('text-[14px]')
    expect(renderWithI18n(<Alert title="Saved" />)).not.toContain('<button')
  })

  it('draws an action that leads somewhere as a link and one that does something as a button', () => {
    const html = renderWithI18n(
      <Alert
        actions={[
          { label: 'Privacy policy', icon: Check, href: 'https://example.org/privacy' },
          { label: 'Try again', icon: Check, onClick: () => {} },
        ]}
        icon={false}
      />,
    )

    expect(html).toMatch(/<a [^>]*href="https:\/\/example\.org\/privacy"[^>]*>.*Privacy policy/)
    expect(html).toMatch(/<button[^>]*>.*Try again/)
    expect(html.match(/<svg/g)).toHaveLength(2)
  })

  // The tint is step 3, where the atoms' own step-11 link text falls under 4.5:1 (#432).
  it.each([
    ['primary', 'text-primary-12'],
    ['secondary', 'text-secondary-12'],
    ['contrast', 'text-contrast-12'],
    ['neutral', 'text-primary-12'],
    ['danger', 'text-danger-12'],
  ] as const)("tints a %s alert's actions at step 12", (color, text) => {
    const html = renderWithI18n(
      <Alert actions={[{ label: 'Try again', onClick: () => {} }]} color={color} />,
    )
    const tag = html.match(/<button[^>]*>/)?.[0] ?? ''

    expect(tag).toContain(text)
    expect(tag).not.toMatch(/text-\w+-11/)
  })

  it('draws no block for an empty list of actions', () => {
    expect(renderWithI18n(<Alert actions={[]} title="Saved" />)).not.toContain('flex-col')
  })
})
