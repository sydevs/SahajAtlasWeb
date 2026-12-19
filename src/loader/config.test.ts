import { describe, expect, it } from 'vitest'

import { parseConfig, resolveRoute } from './config'

const defaultOf = (scriptValue: string | null) => resolveRoute(scriptValue, '').home

/** Whether the page names a route of its own, with no script default to confuse it with. */
const pageNamesRoute = (pageSearch: string | null | undefined, pageHash?: string | null) =>
  resolveRoute(null, pageSearch, pageHash).fromPage

const at = (query: string, pageSearch = '') =>
  parseConfig(`https://atlas.example/auto.js${query}`, pageSearch)

describe('parseConfig', () => {
  it('reads every documented parameter off the script URL', () => {
    const config = at(
      '?key=abc123&map=false&locale=fr&theme=dark&routing=path&base=/fr/map&home=/gb/london&filters=panel&intro=true',
    )

    expect(config).toEqual({
      key: 'abc123',
      map: false,
      locale: 'fr',
      theme: 'dark',
      routing: 'path',
      base: '/fr/map',
      home: '/gb/london',
      alias: false,
      routeFromPage: false,
      filters: 'panel',
      intro: true,
    })
  })

  it('defaults every optional parameter to the permissive answer', () => {
    const config = at('?key=abc123')

    expect(config).toMatchObject({
      map: true,
      routing: 'query',
      routeFromPage: false,
      filters: 'buttons',
      intro: false,
    })
    expect(config.locale).toBeUndefined()
    expect(config.theme).toBeUndefined()
    expect(config.home).toBeUndefined()
    expect(config.base).toBeUndefined()
  })

  it('reports a missing key as null rather than an empty string', () => {
    expect(at('').key).toBeNull()
    expect(at('?key=').key).toBeNull()
  })

  // The settings that were REMOVED, not renamed (#149). Identity and branding belong to the
  // client record, and there are no privacy opt-outs. A stray value must be ignored, not
  // quietly honoured. Otherwise the "configured in the CMS" rule would have an undocumented
  // bypass.
  it.each([
    'analytics=false',
    'geolocation=false',
    'error-reporting=false',
    'name=Somebody%20Else',
    'primary-color=%23ff0000',
    'secondary-color=%2300ff00',
    'mount=/map',
    'base-path=/gb/london',
    // The inline map is a still picture since #466, so there is no gesture to share with the page.
    'gestures=cooperative',
  ])('ignores the removed parameter %s', (param) => {
    const config = at(`?key=abc123&${param}`)

    expect(config).toEqual({
      key: 'abc123',
      map: true,
      locale: undefined,
      theme: undefined,
      routing: 'query',
      alias: false,
      routeFromPage: false,
      filters: 'buttons',
      intro: false,
    })
  })

  it('reads filters=panel, every question open on the map', () => {
    expect(at('?filters=panel').filters).toBe('panel')
  })

  // Only the named values ask for a panel: a misspelt or empty one keeps the buttons a host had.
  it.each(['Panel', 'side', 'sidebar', 'column', 'buttons', '', 'true'])(
    'keeps the filter buttons for filters=%s',
    (value) => {
      expect(at(`?filters=${value}`).filters).toBe('buttons')
    },
  )

  it.each(['true', '1'])('shows the intro line for intro=%s', (value) => {
    expect(at(`?intro=${value}`).intro).toBe(true)
  })

  // Off unless asked for, so a misspelt value leaves a host's page as it was.
  it.each(['', 'false', '0', 'yes', 'on', 'TRUE'])(
    'leaves the intro line off for intro=%s',
    (value) => {
      expect(at(`?intro=${value}`).intro).toBe(false)
    },
  )

  // The rule that exists so a typo can never silently switch off a flow the host relies on.
  describe('boolean parameters', () => {
    it.each(['false', '0'])('treats %s as off', (value) => {
      expect(at(`?map=${value}`).map).toBe(false)
    })

    // Each of these READS like it disables something and must not. `map=no` in particular is the
    // one an integrator writes by accident, and `docs/embedding.md` says so.
    it.each(['no', 'off', 'FALSE', 'False', 'nope', '', 'true', '1'])(
      'leaves the feature on for %s',
      (value) => {
        expect(at(`?map=${value}`).map).toBe(true)
      },
    )

    it('leaves the feature on when the parameter is absent entirely', () => {
      expect(at('?key=x').map).toBe(true)
    })
  })

  describe('routeFromPage — whether the page named the route', () => {
    // A page route means a visitor followed a link, so the widget mounts eagerly and opens onto
    // it. A script default is the host's own view, so it stays lazy and opens nothing.
    it('is true for a route on the page URL', () => {
      const config = parseConfig('https://atlas.example/auto.js?key=k', '?atlas=/gb/london')

      expect(config).toMatchObject({ routeFromPage: true, home: undefined })
    })

    it('is false for a route configured on the script URL', () => {
      const config = parseConfig('https://atlas.example/auto.js?key=k&atlas=/nl', '')

      expect(config).toMatchObject({ routeFromPage: false, home: '/nl' })
    })

    it('is false for a page route the path guard rejected', () => {
      // `?atlas=//evil.example` must not count as a deep link. It would mount eagerly and
      // auto-open on a route this code refused to honour.
      const config = parseConfig('https://atlas.example/auto.js?key=k', '?atlas=//evil.example')

      expect(config).toMatchObject({ routeFromPage: false, home: undefined })
    })

    it('keeps the script default beside a page route, since the bare page shows it', () => {
      const config = parseConfig('https://atlas.example/auto.js?key=k&atlas=/nl', '?atlas=/gb')

      expect(config).toMatchObject({ routeFromPage: true, home: '/nl' })
    })
  })

  describe('routing', () => {
    it('takes path only when asked for by name', () => {
      expect(at('?routing=path').routing).toBe('path')
    })

    it.each(['query', 'hash', 'PATH', 'anything', ''])(
      'falls back to query for %s — the mode that needs no host configuration',
      (value) => {
        expect(at(`?routing=${value}`).routing).toBe('query')
      },
    )
  })

  // The loader carries `base` across verbatim: the widget reads it (`pageBase`), so the rule is
  // not in the bytes every host page loads. An empty one is no base, like an empty `locale=`.
  describe('base', () => {
    it.each([
      ['?routing=path&base=/fr/map', '/fr/map'],
      ['?routing=path&base=/', '/'],
      ['?routing=path&base=%2Ffr%2Fmap%2F', '/fr/map/'],
      ['?routing=path&base=', undefined],
      ['?routing=path', undefined],
    ])('reads %s as %j', (search, expected) => {
      expect(at(search).base).toBe(expected)
    })
  })

  // This runs before anything is on screen, in a page this project does not own. A throw here
  // would take the host's own scripts down with it, so a URL this code cannot parse yields
  // defaults.
  describe('a script src it cannot parse', () => {
    it.each([null, undefined, '', 'not a url'])('yields defaults for %s', (src) => {
      const config = parseConfig(src as string | null | undefined)

      expect(config.key).toBeNull()
      expect(config.map).toBe(true)
      expect(config.routeFromPage).toBe(false)
    })
  })

  it('ignores the path and only reads the query, so any filename works', () => {
    expect(parseConfig('https://atlas.example/v2/auto.js?key=k').key).toBe('k')
    expect(parseConfig('/auto.js?key=k').key).toBe('k')
  })

  it('reads home, and atlas as its deprecated alias that home outranks', () => {
    expect(at('?home=/gb/london')).toMatchObject({ home: '/gb/london', alias: false })
    expect(at('?atlas=/gb/london')).toMatchObject({ home: '/gb/london', alias: true })
    expect(at('?atlas=/nl&home=/gb/london')).toMatchObject({
      home: '/gb/london',
      alias: true,
    })
    expect(at('?home=//evil.example').home).toBeUndefined()
  })
})

describe('resolveRoute', () => {
  // The page's own `?atlas=` means a visitor deep-linked, navigated, or followed a shared link,
  // and the widget opens onto it ahead of any default. The script's default is read apart from it,
  // because the bare page shows the default whatever the visitor's own link names.
  it('reads the script default whether or not the page names a route', () => {
    expect(resolveRoute('/gb/london', '?atlas=/nl/amsterdam')).toEqual({
      home: '/gb/london',
      fromPage: true,
    })
    expect(resolveRoute('/gb/london', '')).toEqual({ home: '/gb/london', fromPage: false })
    expect(resolveRoute('/gb/london', '?utm_source=x').fromPage).toBe(false)
  })

  it('is empty when neither names a route', () => {
    expect(resolveRoute(null, '')).toEqual({ home: undefined, fromPage: false })
    expect(pageNamesRoute('?other=1')).toBe(false)
  })

  it("preserves the host's other parameters in its reading of the page", () => {
    expect(pageNamesRoute('?p=123&atlas=/fr/paris&utm=x')).toBe(true)
  })

  describe('an old #! link on the page', () => {
    it('is a deep link when the page carries no ?atlas=', () => {
      expect(resolveRoute('/nl', '', '#!/gb/london')).toEqual({
        home: '/nl',
        fromPage: true,
      })
      expect(pageNamesRoute('', '#/!/gb/london')).toBe(true)
    })

    it('counts beside ?atlas= too, which is the newer address', () => {
      expect(pageNamesRoute('?atlas=/fr', '#!/gb/london')).toBe(true)
    })

    it('is not a deep link when the guard refuses it, or for a host’s own anchor', () => {
      for (const hash of ['#!//evil.example', '#respond', '#/!/']) {
        expect(resolveRoute('/nl', '', hash)).toEqual({ home: '/nl', fromPage: false })
      }
    })

    it('reaches it through parseConfig', () => {
      expect(parseConfig('https://atlas.example/auto.js?key=k', '', '#!/gb').routeFromPage).toBe(
        true,
      )
    })
  })

  // A route is a route wherever it came from. The page's copy is the MORE likely of the two to
  // be an attack, because it rides on a link somebody clicked. So it gets guarded just as hard.
  describe('both sources are guarded', () => {
    const hostile = [
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/\r/evil.example',
      'https://evil.example',
      'javascript:alert(1)',
      'relative/path',
    ]

    it.each(hostile)('refuses %j from the page', (value) => {
      expect(pageNamesRoute(`?atlas=${encodeURIComponent(value)}`)).toBe(false)
    })

    it.each(hostile)('refuses %j from the script', (value) => {
      expect(defaultOf(value)).toBeUndefined()
    })

    // A hostile value on the page must not poison the script's own safe default.
    it('keeps a safe script default when the page value is refused', () => {
      expect(resolveRoute('/gb/london', '?atlas=//evil.example')).toEqual({
        home: '/gb/london',
        fromPage: false,
      })
    })
  })

  it('survives a malformed query string rather than throwing', () => {
    expect(() => resolveRoute('/gb/london', '?%')).not.toThrow()
  })

  it('is wired into parseConfig, so the page and the script are read apart there too', () => {
    expect(at('?key=k&atlas=/gb/london', '?atlas=/nl/amsterdam')).toMatchObject({
      home: '/gb/london',
      routeFromPage: true,
    })
  })
})
