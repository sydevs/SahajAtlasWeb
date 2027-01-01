// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { namedPages } from './alternates'

type Row = [tag: string, href: string]

const SITE = 'https://sahajayoga.nl'
const offered = ['nl', 'en', 'fr', 'pt-BR']
const mount = { origin: SITE, pathname: '/lessons' }

const named = (param?: string) => namedPages({ param, mount, routing: 'query', offered })
const reduce = (...rows: Row[]) => named(rows.map((row) => row.join('|')).join(' '))

afterEach(() => {
  document.head.innerHTML = ''
  vi.restoreAllMocks()
})

describe('where the rows come from', () => {
  it('reads the script first, then the head in order, and no other link', () => {
    document.head.innerHTML = `
      <link rel="alternate" hreflang="fr" href="${SITE}/fr/lessons">
      <link rel="alternate" type="application/rss+xml" href="${SITE}/feed">
      <link rel="canonical" href="${SITE}/other">
      <link rel="alternate" hreflang="x-default" href="${SITE}/home">`

    expect(named('en|/en/lessons').map(({ pathname }) => pathname)).toEqual([
      '/en/lessons',
      '/fr/lessons',
    ])
  })

  it('still reads the script in a page that broke querySelectorAll', () => {
    vi.spyOn(document.head, 'querySelectorAll').mockImplementation(() => {
      throw new Error('patched')
    })

    expect(named('en|/en/lessons')).toHaveLength(1)
  })

  it('splits the documented spelling, and a malformed pair costs only itself', () => {
    expect(named('fr|/fr/cours  junk |/x en| nl|/nl/a|b').map(({ pathname }) => pathname)).toEqual([
      '/fr/cours',
      '/nl/a|b',
    ])
  })

  it.each([undefined, '', ' '])('reads %o as no list', (value) => {
    expect(named(value)).toEqual([])
  })
})

describe('namedPages', () => {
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
    ['no language at all', 'x-default', `${SITE}/fr`],
    ['a language nobody publishes', 'de', `${SITE}/de`],
    ['an unparseable address', 'fr', 'https://['],
    ['an address that is no page', 'fr', 'mailto:a@sahajayoga.nl'],
    ['the page itself', 'nl', `${SITE}/lessons`],
    ['an empty address', 'nl', ''],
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

  // A path-routed page files its `base`, so naming it as its permalink would list it twice.
  it('spells a path-routed page as that page reports itself', () => {
    const spelling = (href: string) =>
      namedPages({
        param: `fr|${href}`,
        mount: { origin: SITE, pathname: '/en/карта' },
        routing: 'path',
        offered: ['en', 'fr'],
      }).map(({ pathname }) => pathname)

    expect(spelling('/fr/%d0%ba%d0%b0/')).toEqual(['/fr/ка'])
    expect(spelling('/')).toEqual(['/'])
    // The page itself, as its own address bar spells it.
    expect(spelling('/en/%D0%BA%D0%B0%D1%80%D1%82%D0%B0/')).toEqual([])
  })

  // One row over and SahajCloud drops the whole list. Junk must not use up the places either.
  it('sends the first twenty usable rows', () => {
    const rows = Array.from({ length: 25 }, (_, i): Row => ['fr', `/fr/${i}`])
    const sent = reduce(['x-default', '/x'], ...rows)

    expect(sent).toHaveLength(20)
    expect(sent.at(-1)?.pathname).toBe('/fr/19')
  })
})
