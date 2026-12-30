import type { ReactElement } from 'react'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { Check } from 'lucide-react'

import { Link } from './Link'

// Node-only SSR assertions (see `docs/testing.md`). MemoryRouter supplies
// the router context the internal branch needs. The external branch is a
// plain <a> and needs none, but wrapping everything keeps the cases
// comparable.
const render = (ui: ReactElement) => renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>)

// The refusal path calls `reportInternalError`, which logs. Silence it, and
// match on our own prefix, not the call count. MemoryRouter also emits
// React's "useLayoutEffect does nothing on the server" warning through the
// same channel.
const silenceReport = () => vi.spyOn(console, 'error').mockImplementation(() => {})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Link — scheme guard', () => {
  // Safety is decided by the href alone, before the flags are read (see
  // Link.tsx). So every flag combination has to refuse the same href.
  it.each([
    { name: 'bare', props: {} },
    { name: 'external', props: { external: true } },
  ])('refuses a javascript: href — $name', ({ props }) => {
    const spy = silenceReport()
    const html = render(
      <Link href="javascript:alert(1)" {...props}>
        Click me
      </Link>,
    )

    // No anchor at all, and the string never appears in the markup.
    expect(html).not.toContain('<a')
    expect(html).not.toContain('javascript:')
    // It degrades to plain text, instead of vanishing. The failure is visible, not silent.
    expect(html).toContain('<span')
    expect(html).toContain('Click me')
    // It is also reported, so a review can trace bad data back to its caller.
    expect(
      spy.mock.calls.filter(([message]) => String(message).startsWith('[sahaj-atlas] Link')),
    ).toHaveLength(1)
  })

  it.each(['data:text/html,<script>x</script>', 'vbscript:x', 'file:///etc', '#top'])(
    'refuses %s — not site-relative, not an allowed scheme',
    (href) => {
      silenceReport()
      const html = render(<Link href={href}>x</Link>)

      expect(html).toContain('<span')
      expect(html).not.toContain('<a')
    },
  )

  // "Site-relative" means `safePath`, not a leading slash. `//evil.com` is the one that bites:
  // react-router treats a `//` prefix as absolute, renders it verbatim and drops its click
  // interception, so a left-click navigates the HOST page off-origin. The backslash and
  // TAB/LF/CR forms are the strings the WHATWG parser rewrites into that shape.
  it.each(['//evil.com', '/\\evil.com', '/\t/evil.com', '/\n\\evil.com', '/\r/evil.com'])(
    'refuses %j — passes a leading-slash test but is not a same-origin route',
    (href) => {
      silenceReport()
      const html = render(<Link href={href}>x</Link>)

      expect(html).toContain('<span')
      expect(html).not.toContain('<a')
      expect(html).not.toContain('evil.com')
    },
  )
})

describe('Link — allowed schemes still render as before', () => {
  // `HTTPS:` is in the list because the two upstream guards that feed this
  // atom, `SafeUrlSchema` and `validateWebUrl`, are case-insensitive. A
  // case-sensitive test here would refuse a URL they already passed, and
  // silently degrade the link to text.
  it.each([
    'https://example.com/',
    'http://example.com/',
    'HTTPS://example.com/',
    'mailto:a@example.com',
    'tel:+4412345',
  ])('renders %s on a plain <a>, with no rel or target the caller did not ask for', (href) => {
    const html = render(<Link href={href}>Go</Link>)

    expect(html).toMatch(/^<a[\s>]/)
    expect(html).toContain(`href="${href}"`)
    expect(html).toContain('Go')
    expect(html).not.toContain('rel=')
    expect(html).not.toContain('target=')
  })

  it('carries the safe rel, the new tab and the arrow when the caller asks for `external`', () => {
    const html = render(
      <Link external href="https://example.com/">
        Go
      </Link>,
    )

    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('lucide-arrow-up-right')
  })

  it('keeps the new tab and the safe rel but draws no arrow with `unmarked`', () => {
    const html = render(
      <Link external unmarked href="https://example.com/">
        Go
      </Link>,
    )

    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('target="_blank"')
    expect(html).not.toContain('lucide-arrow-up-right')
  })

  it('draws no arrow on a button-looking external link with `unmarked`', () => {
    const html = render(
      <Link external unmarked href="https://example.com/" icon={Check} variant="flat">
        Go
      </Link>,
    )

    expect(html).not.toContain('lucide-arrow-up-right')
    expect(html).toContain('<span class="min-w-0 truncate literal-count">Go</span>')
  })

  it.each([
    ['primary', 'text-primary-11'],
    ['secondary', 'text-secondary-11'],
    ['contrast', 'text-contrast-11'],
    ['neutral', 'text-inherit'],
  ] as const)('colours a text link by its %s role at the readable step', (color, expected) => {
    expect(
      render(
        <Link color={color} href="https://example.com/">
          Go
        </Link>,
      ),
    ).toContain(expected)
  })

  it('opens no new tab and draws no arrow without `external`', () => {
    const html = render(<Link href="https://example.com/">Go</Link>)

    expect(html).not.toContain('target=')
    expect(html).not.toContain('lucide-arrow-up-right')
  })

  it('takes no raw `target`: the type refuses it', () => {
    // @ts-expect-error `target` is not a Link prop; `external` is the one way to a new tab.
    const html = render(<Link href="https://example.com/" target="_blank" />)

    expect(html).toBeTruthy()
  })

  it("draws a Button's look, with its glyph and truncating label, given a `variant`", () => {
    const html = render(
      <Link external href="https://example.com/" icon={Check} size="lg" variant="flat">
        Go
      </Link>,
    )

    expect(html).toContain('bg-gray-3')
    expect(html).toContain('h-12')
    expect(html).toContain('text-[20px]')
    expect(html).toContain('<span class="min-w-0 truncate literal-count">Go</span>')
  })
})

describe('Link — site-relative hrefs', () => {
  it('routes a site-relative href internally rather than refusing it', () => {
    const html = render(<Link href="/regions/france">France</Link>)

    expect(html).toContain('href="/regions/france"')
    expect(html).toContain('France')
    expect(html).not.toContain('<span')
  })

  it('does not refuse a site-relative href just because a flag is set', () => {
    // The guard must not have become stricter: a flag on an internal path still yields a link.
    // This deliberately does NOT bless the markup — no caller pairs `external` with a
    // site-relative href today, and the plain `<a href="/gb" target="_blank">` it renders
    // resolves against the HOST page. Routing it is its own work.
    const html = render(
      <Link external href="/gb">
        GB
      </Link>,
    )

    expect(html).toContain('href="/gb"')
    expect(html).not.toContain('<span')
  })
})
