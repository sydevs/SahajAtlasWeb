import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Check } from 'lucide-react'

import { Button } from '@/components/atoms/Button'

describe('Button', () => {
  // Icon-only buttons sit in flex header rows beside long shrinkable titles (EventView's
  // close). The default flex-shrink squashed the fixed square into a rectangle, leaving the
  // hover surface off the glyph, so the atom pins the squared width and `shrink-0` both.
  it('keeps icon-only buttons a fixed square under flex compression', () => {
    const html = renderToStaticMarkup(
      <Button iconOnly icon={Check} size="sm" variant="ghost">
        Close
      </Button>,
    )

    expect(html).toContain('shrink-0')
    expect(html).toContain('w-8')
  })

  // The label an icon-only button does not draw is its name: one string, so the hint a mouse
  // sees and the name a screen reader speaks cannot part company.
  it('names an icon-only button by its label, and draws the glyph alone', () => {
    const html = renderToStaticMarkup(
      <Button iconOnly icon={Check}>
        Close map
      </Button>,
    )

    expect(html).toContain('aria-label="Close map"')
    expect(html).not.toContain('>Close map<')
    expect(renderToStaticMarkup(<Button icon={Check}>Close map</Button>)).not.toContain(
      'aria-label',
    )
  })

  it('leaves labeled buttons shrinkable', () => {
    const html = renderToStaticMarkup(<Button size="sm">Label</Button>)

    expect(html).not.toContain('shrink-0')
  })

  it('always renders a real <button>, and a button that does not submit by default', () => {
    const html = renderToStaticMarkup(<Button>Press</Button>)

    expect(html).toMatch(/^<button[\s>]/)
    expect(html).toContain('type="button"')
  })

  // A string label truncates inside its own span, so `overflow: hidden` never reaches the root
  // and its 44px tap area (`touch-target`) is not clipped.
  it('wraps a string label in a truncating span and leaves an element child alone', () => {
    const text = renderToStaticMarkup(<Button>Register</Button>)
    const element = renderToStaticMarkup(
      <Button>
        <b>Register</b>
      </Button>,
    )

    expect(text).toContain('<span class="min-w-0 truncate literal-count">Register</span>')
    expect(element).not.toContain('truncate')
  })

  // One glyph size per control size, a step larger with no label beside it. The glyph is 1em, so
  // its size is the font size the atom sets, and a call site's `icon:` class can change it.
  it.each([
    { size: 'sm', labelled: 18, only: 20 },
    { size: 'md', labelled: 18, only: 20 },
    { size: 'lg', labelled: 20, only: 24 },
  ] as const)('sets the glyph to $labelled/$only px at $size, hidden from assistive tech', (c) => {
    const labelled = renderToStaticMarkup(
      <Button icon={Check} size={c.size}>
        Go
      </Button>,
    )
    const only = renderToStaticMarkup(
      <Button iconOnly icon={Check} size={c.size}>
        Go
      </Button>,
    )

    expect(labelled).toMatch(new RegExp(`<svg[^>]*text-\\[${c.labelled}px\\][^>]*data-icon=""`))
    expect(labelled).toContain('aria-hidden="true"')
    expect(only).toContain(`text-[${c.only}px]`)
  })

  it('draws the dismiss size and colour: a bare 14px glyph that takes the surface’s text colour', () => {
    const html = renderToStaticMarkup(
      <Button iconOnly color="current" icon={Check} radius="full" size="xs">
        Close
      </Button>,
    )
    const tag = html.match(/<button[^>]*>/)?.[0] ?? ''

    expect(html).toContain('text-[14px]')
    expect(tag).toContain('opacity-80')
    expect(tag).toContain('touch-target')
    expect(tag).toContain('relative')
    expect(tag).not.toMatch(/\b(h-8|h-10|h-12|w-8|w-10)\b/)
  })

  // A glyph-only control is one glyph wide, so a spinner beside the glyph overflowed the square.
  it('swaps the glyph for the spinner while loading, and keeps the label', () => {
    const icon = renderToStaticMarkup(
      <Button iconOnly loading icon={Check}>
        Close
      </Button>,
    )
    const labelled = renderToStaticMarkup(
      <Button loading icon={Check}>
        Send
      </Button>,
    )
    const plain = renderToStaticMarkup(<Button loading>Send</Button>)

    expect(icon).not.toContain('lucide-check')
    expect(icon).toContain('animate-spin')
    expect(icon).not.toContain('role="status"')
    expect(labelled).not.toContain('lucide-check')
    expect(labelled).toContain('animate-spin')
    expect(labelled).toContain('Send')
    expect(plain).toContain('animate-spin')
  })

  // A toolbar control holding an answer fills in primary, and an outline fills solid, so a
  // chosen filter reads as on at a glance on both surfaces.
  it('fills a selected control in primary, solid where it was bordered', () => {
    const bordered = renderToStaticMarkup(
      <Button selected variant="bordered">
        When
      </Button>,
    )
    const floating = renderToStaticMarkup(
      <Button selected variant="floating">
        When
      </Button>,
    )
    const unselected = renderToStaticMarkup(<Button variant="bordered">When</Button>)

    expect(bordered).toContain('bg-primary-12')
    expect(bordered).not.toContain('bg-transparent')
    expect(floating).toContain('bg-primary-12')
    expect(unselected).toContain('border-gray-6')
    expect(unselected).not.toContain('selected')
  })
})
