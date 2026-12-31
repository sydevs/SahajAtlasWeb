// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import {
  MAX_REPORT_ALTERNATES,
  alternateLinks,
  parseAlternatesParam,
  reportAlternates,
} from './alternates'

const SITE = 'https://sahajayoga.nl'

const reduce = (...rows: [tag: string, href: string][]) =>
  reportAlternates({
    rows: rows.map(([tag, href]) => ({ tag, href })),
    pageHref: `${SITE}/lessons?atlas=/nl`,
    mount: { origin: SITE, pathname: '/lessons' },
    localeOf: (tag) => ['nl', 'en', 'fr', 'pt-BR'].find((locale) => locale === tag),
  })

describe('alternateLinks', () => {
  afterEach(() => {
    document.head.innerHTML = ''
  })

  it('reads the hreflang rows in order, resolved, and no other link', () => {
    document.head.innerHTML = `
      <link rel="alternate" hreflang="fr" href="/fr/lessons">
      <link rel="alternate" type="application/rss+xml" href="/feed">
      <link rel="canonical" href="/lessons">
      <link rel="alternate" hreflang="x-default" href="${SITE}/lessons">`

    expect(alternateLinks(document)).toEqual([
      { tag: 'fr', href: new URL('/fr/lessons', document.baseURI).href },
      { tag: 'x-default', href: `${SITE}/lessons` },
    ])
  })

  it('answers none in a page that broke querySelectorAll', () => {
    const head = {
      querySelectorAll: () => {
        throw new Error('patched')
      },
    }

    expect(alternateLinks({ head } as unknown as Document)).toEqual([])
  })
})

describe('parseAlternatesParam', () => {
  it('splits the documented spelling, and a malformed pair costs only itself', () => {
    expect(parseAlternatesParam('fr|/fr/cours  junk |/x en| de|https://site.org/de/a|b')).toEqual([
      { tag: 'fr', href: '/fr/cours' },
      { tag: 'de', href: 'https://site.org/de/a|b' },
    ])
  })

  it.each([undefined, '', ' '])('reads %o as no list', (value) => {
    expect(parseAlternatesParam(value)).toEqual([])
  })
})

describe('reportAlternates', () => {
  it('reduces an address as the mount is, and resolves a relative one against the page', () => {
    expect(
      reduce(['fr', '/fr/cours?token=secret#top'], ['pt-BR', 'https://www.sahajayoga.nl/?p=42']),
    ).toEqual([
      { locale: 'fr', origin: SITE, pathname: '/fr/cours' },
      { locale: 'pt-BR', origin: 'https://www.sahajayoga.nl', pathname: '/?p=42' },
    ])
  })

  it.each([
    ['another site', 'fr', 'https://elsewhere.example/fr'],
    ['a protocol-relative other site', 'fr', '//elsewhere.example/fr'],
    ['a language nobody publishes', 'x-default', `${SITE}/fr`],
    ['an unparseable address', 'fr', 'https://['],
    ['an address that is no page', 'fr', 'mailto:a@sahajayoga.nl'],
    ['the page itself', 'nl', `${SITE}/lessons`],
    ['the page itself, spelled another way', 'nl', 'https://www.sahajayoga.nl/lessons/'],
  ])('drops %s and keeps the rest', (_, tag, href) => {
    expect(reduce([tag, href], ['en', '/en/lessons'])).toEqual([
      { locale: 'en', origin: SITE, pathname: '/en/lessons' },
    ])
  })

  it('sends a page named twice once, as first named', () => {
    expect(reduce(['fr', '/fr/cours'], ['en', `${SITE}/fr/cours/`])).toEqual([
      { locale: 'fr', origin: SITE, pathname: '/fr/cours' },
    ])
  })

  // One row over and SahajCloud drops the whole list. Junk must not use up the places either.
  it('sends the first twenty usable rows', () => {
    const rows = Array.from({ length: 25 }, (_, i): [string, string] => ['fr', `/fr/${i}`])
    const sent = reduce(['x-default', '/x'], ...rows)

    expect(MAX_REPORT_ALTERNATES).toBe(20)
    expect(sent).toHaveLength(20)
    expect(sent.at(-1)?.pathname).toBe('/fr/19')
  })
})
