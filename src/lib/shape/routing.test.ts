import { describe, expect, it } from 'vitest'

import {
  ROUTE_PARAM,
  WORLD_ROUTE,
  homeRegionOf,
  homeRouteFor,
  hrefFor,
  liftAppSearch,
  mountDecision,
  mountPrefix,
  pageBase,
  pathHrefFor,
  spellingToRoute,
  legacyTarget,
  routeFromLegacyFragment,
  routeFromParam,
  routeFromPathname,
  routeToParam,
} from './routing'

const HOST = 'https://host.example/classes'

describe('routeToParam', () => {
  it('leaves a plain route readable', () => {
    // The whole reason `/` is restored after encoding: this is the string a visitor sees in a
    // shared link, and `%2Fnl%2Famsterdam%2F1204` is noise.
    expect(routeToParam('/nl/amsterdam/1204')).toBe('/nl/amsterdam/1204')
  })

  it('leaves a comma readable, because every coordinate pair is one', () => {
    expect(routeToParam('/search?center=4.9,52.3')).toContain('4.9,52.3')
  })

  it('encodes the nested query separator, so host and widget params stay distinguishable', () => {
    expect(routeToParam('/search?a=1&b=2')).toBe('/search%3Fa%3D1%26b%3D2')
  })

  it('encodes an accented slug rather than emitting raw non-ASCII', () => {
    expect(routeToParam('/be/liège')).toBe('/be/li%C3%A8ge')
  })
})

describe('routeFromParam', () => {
  it('reads our parameter and ignores the host’s', () => {
    expect(routeFromParam('?p=123&atlas=/nl/amsterdam&utm=x')).toBe('/nl/amsterdam')
  })

  it('round-trips everything routeToParam produces', () => {
    // The pairing that matters: anything we write must read back identically, or a shared link
    // opens somewhere other than where it was copied from.
    for (const route of [
      '/',
      '/nl/amsterdam/1204',
      '/search?center=4.9,52.3',
      '/search?a=1&b=2',
      '/be/liège',
      '/search?q=a+b',
    ]) {
      expect(routeFromParam(`?${ROUTE_PARAM}=${routeToParam(route)}`)).toBe(route)
    }
  })

  // ⚠ The internal path is DECODED, so running an already-decoded route back through the encoder
  // would yield `%25C3`. This is the case that breaks accented slugs, and `path.test.ts` pins the
  // same shape for `webPath`.
  it('does not double-decode', () => {
    expect(routeFromParam(`?${ROUTE_PARAM}=/be/li%25C3%25A8ge`)).toBe('/be/li%C3%A8ge')
  })

  it('is undefined when the parameter is absent', () => {
    expect(routeFromParam('?p=123')).toBeUndefined()
    expect(routeFromParam('')).toBeUndefined()
    expect(routeFromParam(null)).toBeUndefined()
  })

  // Ported verbatim from hash.test.ts. This value rides on a link somebody clicked, which makes it
  // the MORE likely of the app's two route sources to be adversarial.
  it.each([
    ['//evil.example', 'protocol-relative'],
    ['/\\evil.example', 'a leading backslash, which browsers normalise to a slash'],
    ['/\t/evil.example', 'TAB, which the URL parser strips before parsing'],
    ['/\n/evil.example', 'LF'],
    ['/\r/evil.example', 'CR'],
    ['https://evil.example', 'absolute'],
    ['javascript:alert(1)', 'a scheme'],
    ['relative/path', 'not site-relative'],
  ])('refuses %j (%s)', (value) => {
    expect(routeFromParam(`?${ROUTE_PARAM}=${encodeURIComponent(value)}`)).toBeUndefined()
  })

  it('never throws on a malformed query string', () => {
    expect(() => routeFromParam('?%')).not.toThrow()
  })
})

describe('hrefFor', () => {
  it('returns an absolute URL on the host’s origin', () => {
    expect(hrefFor(HOST, '/nl/amsterdam')).toBe('https://host.example/classes?atlas=/nl/amsterdam')
  })

  // WordPress's default permalink is `/?p=123`, and this feature exists for WordPress hosts.
  it('preserves the host’s own parameters', () => {
    expect(hrefFor('https://host.example/?p=123', '/nl')).toBe(
      'https://host.example/?p=123&atlas=/nl',
    )
  })

  it('replaces our parameter rather than appending a second', () => {
    const once = hrefFor(`${HOST}?atlas=/gb`, '/nl')

    expect(once).toBe(`${HOST}?atlas=/nl`)
    expect(once.match(/atlas=/g)).toHaveLength(1)
  })

  it('writes no parameter for the world list when there is no home view', () => {
    // The bare page is the root then, so "no parameter" still means one thing.
    expect(hrefFor(`${HOST}?atlas=/gb`, '/')).toBe(HOST)
  })

  describe('with a home view', () => {
    it('writes the bare page for the home view itself, keeping the host’s parameters', () => {
      expect(hrefFor(`${HOST}?p=1&atlas=/gb/london#top`, '/nl', '/nl')).toBe(`${HOST}?p=1#top`)
    })

    it('spells the world list /world, so the bare page can mean the home view', () => {
      expect(hrefFor(HOST, '/', '/nl')).toBe(`${HOST}?atlas=/world`)
    })

    it('spells the world list with a query of its own as /world, never as the bare page', () => {
      expect(hrefFor(HOST, '/?days=2', '/nl')).toBe(`${HOST}?atlas=/world%3Fdays%3D2`)
    })

    it('spells a route below the home view out whole', () => {
      expect(hrefFor(HOST, '/nl/amsterdam', '/nl')).toBe(`${HOST}?atlas=/nl/amsterdam`)
    })

    it('writes a home view that carries a query out, since the parameter holds all of it', () => {
      expect(hrefFor(HOST, '/nl?days=2', '/nl')).toBe(`${HOST}?atlas=/nl%3Fdays%3D2`)
    })
  })

  it('keeps the host’s fragment', () => {
    expect(hrefFor(`${HOST}#respond`, '/nl')).toBe(`${HOST}?atlas=/nl#respond`)
  })

  // A host served at a doubled path has `pathname === '//classes'`. A relative
  // href built from that would read as protocol-relative, and leave the
  // origin on middle-click.
  it('cannot emit a protocol-relative href from a doubled host path', () => {
    const href = hrefFor('https://host.example//classes', '/nl')

    expect(href.startsWith('https://host.example//classes')).toBe(true)
  })

  it('returns an empty string rather than throwing on an unparseable page URL', () => {
    expect(hrefFor('not a url', '/nl')).toBe('')
  })
})

describe('routeFromLegacyFragment', () => {
  it('reads an old link’s route, its query still encoded', () => {
    expect(routeFromLegacyFragment('#!/gb/london')).toBe('/gb/london')
    expect(routeFromLegacyFragment('#!/search?q=London%2C%20UK&center=-0.12,51.5')).toBe(
      '/search?q=London%2C%20UK&center=-0.12,51.5',
    )
  })

  // react-router normalised the basename on the first click, so this is the spelling most
  // copied links carry.
  it('reads the spelling the old router wrote after a click', () => {
    expect(routeFromLegacyFragment('#/!/gb/london')).toBe('/gb/london')
    expect(routeFromLegacyFragment('#/!/search?q=x')).toBe('/search?q=x')
  })

  it('decodes the path, as a pathname route is decoded', () => {
    expect(routeFromLegacyFragment('#!/be/li%C3%A8ge')).toBe('/be/liège')
  })

  it('ignores every fragment that is not one of ours', () => {
    for (const hash of [
      '',
      '#respond',
      '#!',
      '#!gb',
      '#/!',
      '#/!gb',
      '#!/',
      '#/!/',
      '#/gb/london',
      '#x/gb/london',
      undefined,
      null,
    ]) {
      expect(routeFromLegacyFragment(hash)).toBeUndefined()
    }
  })

  it('refuses what the path guard refuses, encoded or not', () => {
    expect(routeFromLegacyFragment('#!//evil.example')).toBeUndefined()
    expect(routeFromLegacyFragment('#!/\\evil.example')).toBeUndefined()
    expect(routeFromLegacyFragment('#/!//evil.example')).toBeUndefined()
    // A segment that decodes to a slash stays encoded, so this is a slug, not a second slash.
    expect(routeFromLegacyFragment('#!/%2F%2Fevil.example')).toBe('/%2F%2Fevil.example')
  })
})

describe('legacyTarget', () => {
  it.each([
    ['#!/events/1394', { collection: 'events', legacyId: 1394 }],
    ['#/!/events/1394', { collection: 'events', legacyId: 1394 }],
    ['#!/events/1394/', { collection: 'events', legacyId: 1394 }],
    ['#!/events/1394?utm_source=email', { collection: 'events', legacyId: 1394 }],
    ['#!/countries/44', { collection: 'regions', level: 'country', legacyId: 44 }],
    ['#!/regions/42', { collection: 'regions', level: 'region', legacyId: 42 }],
    ['#!/areas/2', { collection: 'regions', level: 'city', legacyId: 2 }],
    ['#!/venues/38', { collection: 'regions', level: 'venue', legacyId: 38 }],
  ])('reads %j as a record of the retired atlas', (hash, record) => {
    expect(legacyTarget(hash)).toEqual({ record })
  })

  it('reads a country code as the country’s own slug', () => {
    expect(legacyTarget('#!/countries/GB')).toEqual({ route: '/gb' })
    expect(legacyTarget('#/!/countries/be')).toEqual({ route: '/be' })
  })

  // A number under a place's own slugs is one of today's ids, and the old search already spelled
  // its parameters the way today's does.
  it.each([
    '/gb/london/1204',
    '/gb/london',
    '/search?q=Paris&center=2.35,48.85',
    '/constructor/12',
  ])('keeps today’s route %j as it is', (route) => {
    expect(legacyTarget(`#!${route}`)).toEqual({ route })
  })

  it('is undefined for a fragment that is not an old link', () => {
    for (const hash of ['', '#respond', '#!/', '#/events/1394', '#!//evil.example', null]) {
      expect(legacyTarget(hash)).toBeUndefined()
    }
  })
})

describe('mountDecision', () => {
  // The old number is another class's id today, so the home view is the only safe answer left.
  it('never boots at a retired atlas’s number', () => {
    const hash = '#!/events/1394'

    expect(mountDecision({ routing: 'query', search: '', hash, home: '/gb' }).path).toBe('/gb')
    expect(
      mountDecision({ routing: 'path', search: '', pathname: '/map', base: '/map', hash }).path,
    ).toBe('/')
  })

  it('takes the route already in the page’s URL over the home view', () => {
    expect(mountDecision({ routing: 'query', search: '?atlas=/nl', home: '/gb' })).toMatchObject({
      mode: 'query',
      path: '/nl',
    })
  })

  it('falls back to the home view, then to the root', () => {
    expect(mountDecision({ routing: 'query', search: '', home: '/gb' }).path).toBe('/gb')
    expect(mountDecision({ routing: 'query', search: '' }).path).toBe('/')
  })

  it('refuses a hostile route in the page URL and falls through to the home view', () => {
    expect(
      mountDecision({ routing: 'query', search: '?atlas=//evil.example', home: '/gb' }).path,
    ).toBe('/gb')
  })

  it('reads the world spelling as the world list, and a spelled-out home view as itself', () => {
    expect(mountDecision({ routing: 'query', search: '?atlas=/world', home: '/nl' }).path).toBe('/')
    expect(mountDecision({ routing: 'query', search: '?atlas=/nl', home: '/nl' }).path).toBe('/nl')
  })

  it('opens the bare page of a path-mode host on the home view, and /world on the list', () => {
    const PATH = { routing: 'path', search: '', prefix: '/locatelessons', home: '/nl' } as const

    expect(mountDecision({ ...PATH, pathname: '/locatelessons' })).toMatchObject({
      mode: 'path',
      path: '/nl',
    })
    expect(mountDecision({ ...PATH, pathname: '/locatelessons/world' }).path).toBe('/')
    expect(mountDecision({ ...PATH, pathname: '/locatelessons/nl' }).path).toBe('/nl')
    expect(mountDecision({ ...PATH, pathname: '/locatelessons/nl/amsterdam' }).path).toBe(
      '/nl/amsterdam',
    )
  })

  // A route we cannot write is a route nobody can link to, and mounting a query router over a URL
  // that refuses writes would fail on the visitor's first click rather than at boot.
  it('degrades to memory when the URL cannot be written', () => {
    expect(mountDecision({ routing: 'query', search: '', urlWritable: false }).mode).toBe('memory')
  })

  it('assumes writable when nobody probed', () => {
    expect(mountDecision({ routing: 'query', search: '' }).mode).toBe('query')
  })

  describe('an old #! link', () => {
    it('fills a URL that names no route', () => {
      expect(
        mountDecision({ routing: 'query', search: '', hash: '#!/gb/london', home: '/nl' }),
      ).toMatchObject({ path: '/gb/london' })
    })

    // The widget keeps the fragment while it writes ?atlas=, so beside one it is the older.
    it('loses to a route already in ?atlas=', () => {
      expect(
        mountDecision({ routing: 'query', search: '?atlas=/fr', hash: '#!/gb/london' }).path,
      ).toBe('/fr')
    })

    it('fills the root of a path-mode subtree, and loses to a route in the pathname', () => {
      const PATH = { routing: 'path', search: '', prefix: '/map', hash: '#!/search?q=x' } as const

      expect(mountDecision({ ...PATH, pathname: '/map' })).toMatchObject({
        mode: 'path',
        path: '/search?q=x',
      })
      expect(mountDecision({ ...PATH, pathname: '/map/gb/sevenoaks/1509' }).path).toBe(
        '/gb/sevenoaks/1509',
      )
    })

    it('is not read from any other fragment', () => {
      expect(mountDecision({ routing: 'query', search: '', hash: '#respond' })).toMatchObject({
        path: '/',
      })
    })
  })

  describe('routing=path', () => {
    const PATH = {
      routing: 'path',
      search: '',
      pathname: '/map/gb/london',
      prefix: '/map',
    } as const

    it('mounts in path mode once a prefix is known', () => {
      const decision = mountDecision(PATH)

      expect(decision.mode).toBe('path')
      expect(decision.routing).toBe('path')
      expect(decision.path).toBe('/gb/london')
      expect(decision.prefix).toBe('/map')
      expect(decision.warning).toBeUndefined()
    })

    it('reads the root of the subtree as the root route', () => {
      expect(mountDecision({ ...PATH, pathname: '/map' }).path).toBe('/')
      expect(mountDecision({ ...PATH, pathname: '/map/' }).path).toBe('/')
    })

    it('reads the route’s query out of ?atlas=, and leaves the host’s params alone', () => {
      const decision = mountDecision({
        ...PATH,
        pathname: '/map/search',
        search: '?utm_source=news&atlas=center=4.9,52.3',
      })

      expect(decision.path).toBe('/search?center=4.9,52.3')
    })

    // A leading slash means a query-mode route sitting in a path-mode URL — a stale link, or a
    // host mid-switch. Reading it as a query string would produce nonsense, so it is refused.
    it('ignores a query-mode ?atlas= value it finds in a path-mode URL', () => {
      expect(mountDecision({ ...PATH, search: '?atlas=/nl/amsterdam' }).path).toBe('/gb/london')
    })

    // ⚠ Without a prefix path mode cannot be honoured at all — the record has not arrived, or the
    // client has no canonical embed. Falling back silently is the failure this whole branch of
    // `mountDecision` exists to avoid.
    it('falls back to query, loudly, when no prefix is available', () => {
      const decision = mountDecision({ routing: 'path', search: '', pathname: '/map' })

      expect(decision.mode).toBe('query')
      expect(decision.routing).toBe('query')
      expect(decision.warning).toMatch(/`base=`/)
    })

    // The script's own declaration outranks the deprecated record-derived prefix.
    it('mounts under the script base rather than the record prefix', () => {
      const decision = mountDecision({ ...PATH, base: '/fr/map', pathname: '/fr/map/gb/london' })

      expect(decision).toMatchObject({ mode: 'path', prefix: '/fr/map', path: '/gb/london' })
    })

    // ⚠ A `base` we cannot use names the VALUE, never the missing parameter above: the host did
    // send one, and quietly using the record's prefix instead would hide that theirs was ignored.
    it('names a base it refuses, rather than falling back to the record prefix', () => {
      const decision = mountDecision({ ...PATH, base: '/map?p=1' })

      expect(decision.mode).toBe('query')
      expect(decision.warning).toContain('`base=/map?p=1`')
      expect(decision.warning).toContain('not a plain path')
    })

    // ⚠ #92's blank widget in its second form: react-router renders `null` on a basename miss,
    // silently. We refuse to enter path mode instead, and say which prefix we expected.
    it('falls back to query, loudly, when the page is outside the prefix', () => {
      const decision = mountDecision({ ...PATH, pathname: '/blog/post' })

      expect(decision.mode).toBe('query')
      expect(decision.warning).toContain('/map')
    })

    it('refuses a prefix that only looks like a match at the string level', () => {
      // `/mapped` is not inside `/map`. A prefix has to land on a segment boundary.
      expect(mountDecision({ ...PATH, pathname: '/mapped/gb' }).mode).toBe('query')
    })

    // Memory is a degradation of the URL itself, so it outranks a mode that needs to write one.
    it('is outranked by an unwritable URL', () => {
      expect(mountDecision({ ...PATH, urlWritable: false }).mode).toBe('memory')
    })

    it('says nothing when query was what was asked for', () => {
      expect(mountDecision({ routing: 'query', search: '' }).warning).toBeUndefined()
    })
  })
})

describe('pageBase', () => {
  it.each([
    ['/map', '/map'],
    ['/fr/map', '/fr/map'],
    // The host's spelling of its own page, either way round.
    ['/fr/map/', '/fr/map'],
    ['/fr/trouver-un-cours/', '/fr/trouver-un-cours'],
    ['/bg/%D0%BA%D0%B0%D1%80%D1%82%D0%B0', '/bg/%D0%BA%D0%B0%D1%80%D1%82%D0%B0'],
    // The site root is a real base, and is the empty prefix.
    ['/', ''],
    [' /map ', '/map'],
  ])('reads %j as %j', (raw, expected) => {
    expect(pageBase(raw)).toBe(expected)
  })

  // Refused rather than guessed at: each is reported, and the widget query-routes.
  it.each([
    [undefined],
    [null],
    [''],
    ['map'],
    ['//evil.example'],
    ['/\\evil.example'],
    ['/map?lang=fr'],
    ['/map#top'],
    ['/a//b'],
    ['/map/../wp-admin'],
    ['/map/./x'],
    ['/my map'],
  ])('refuses %j', (raw) => {
    expect(pageBase(raw)).toBeUndefined()
  })

  it('serves a deep link under a language folder, which no record could name', () => {
    const prefix = pageBase('/fr/map')

    expect(prefix).toBe('/fr/map')
    expect(
      mountDecision({ routing: 'path', search: '', pathname: '/fr/map/nl/amsterdam', prefix }),
    ).toMatchObject({ mode: 'path', path: '/nl/amsterdam', prefix: '/fr/map' })
  })
})

describe('mountPrefix', () => {
  const HOST = 'wemeditate.com'

  it('takes the path half of a mount key', () => {
    expect(mountPrefix('wemeditate.com/map', HOST)).toBe('/map')
  })

  it('tolerates a pasted full URL, because that is the obvious operator mistake', () => {
    expect(mountPrefix('https://wemeditate.com/map', HOST)).toBe('/map')
  })

  it('normalises a trailing slash away, so the prefix never doubles the route’s own', () => {
    expect(mountPrefix('wemeditate.com/map/', HOST)).toBe('/map')
  })

  it('reads an explicit root mount as the empty prefix', () => {
    // `splitMountKey` writes at least the pathname's `/`, so this is the shape a real root mount
    // arrives in — and `''` genuinely means "mount at the root".
    expect(mountPrefix('wemeditate.com/', HOST)).toBe('')
  })

  // ⚠ The sharp one: `''` disables `routeFromPathname`'s segment-boundary check, so a prefix that
  // reaches `''` by accident makes the #92 basename-miss guard unable to fire, and path mode then
  // adopts the host's entire URL space, rewriting whatever page it is on. A root mount has to be
  // spelled with the slash; everything slashless is a malformed key.
  it.each(['wemeditate.com', 'map', 'not a url', 'javascript:alert(1)'])(
    'refuses a slashless value rather than claiming the whole origin: %j',
    (embed) => {
      expect(mountPrefix(embed, HOST)).toBeUndefined()
    },
  )

  it('is absent for an absent or blank embed', () => {
    expect(mountPrefix(undefined, HOST)).toBeUndefined()
    expect(mountPrefix(null, HOST)).toBeUndefined()
    expect(mountPrefix('   ', HOST)).toBeUndefined()
  })

  // The record names the page the widget is mounted on. Being somewhere else is not a
  // canonical-ownership question — it is the only thing confining path mode to a subtree.
  it('refuses a mount key for a different host', () => {
    expect(mountPrefix('wemeditate.com/map', 'evil.example')).toBeUndefined()
    expect(mountPrefix('wemeditate.com/map', undefined)).toBeUndefined()
  })

  it('matches the host case-insensitively', () => {
    expect(mountPrefix('WeMeditate.com/map', HOST)).toBe('/map')
  })

  // ⚠ A mount key keeps the port (`splitMountKey` records `url.host`), and a colon before the
  // first slash is exactly what a too-eager scheme strip mistakes for a scheme. Loosening that
  // regex to also match a scheme without `//` left host `5173` here, and only a browser showed it.
  it('handles a host with a port, which is what a mount key actually carries', () => {
    expect(mountPrefix('localhost:5173/pathmode', 'localhost:5173')).toBe('/pathmode')
    expect(mountPrefix('http://localhost:5173/pathmode', 'localhost:5173')).toBe('/pathmode')
  })

  // The mount ends up in an `<a href>`, so it takes the same guard every
  // other server-provided path takes. This runs before the trailing-slash
  // strip, or `host//` normalises to `''` and reaches the root-mount answer
  // without ever meeting it.
  it.each(['//evil.com', '/\\evil.com', '/\tevil', '//'])(
    'refuses a mount path that is not safe: %j',
    (path) => {
      expect(mountPrefix(`${HOST}${path}`, HOST)).toBeUndefined()
    },
  )
})

describe('routeFromPathname', () => {
  it('strips the prefix', () => {
    expect(routeFromPathname('/map/gb/london', '/map')).toBe('/gb/london')
  })

  it('works with an empty prefix (a root mount)', () => {
    expect(routeFromPathname('/gb/london', '')).toBe('/gb/london')
  })

  it('is undefined outside the prefix, never a best guess', () => {
    expect(routeFromPathname('/blog', '/map')).toBeUndefined()
    expect(routeFromPathname('/mapped/gb', '/map')).toBeUndefined()
  })

  it('reads the route’s query from ?atlas=, ignoring the host’s own parameters', () => {
    expect(routeFromPathname('/map/search', '/map', '?utm=x&atlas=sort=distance%26q=Lille')).toBe(
      '/search?sort=distance&q=Lille',
    )
  })

  it('is just the path when there is no ?atlas=', () => {
    expect(routeFromPathname('/map/search', '/map', '?utm=x')).toBe('/search')
  })

  it('decodes a native-script slug, so one route spelling comes out of both URL shapes', () => {
    expect(routeFromPathname('/map/bg/%D1%81%D0%BE%D1%84%D0%B8%D1%8F', '/map')).toBe('/bg/софия')
  })

  // ⚠ The guard reads the DECODED route, and `safeDecode` is what keeps a structural character
  // from ever reaching it: a segment decoding to `/`, `\\` or a control character stays encoded,
  // so `//evil.example` cannot be composed out of one slug. The route survives as a slug no
  // place answers to, rather than as a refusal.
  it('never decodes an encoded separator into the route', () => {
    expect(routeFromPathname('/map/%2F%2Fevil.example', '/map')).toBe('/%2F%2Fevil.example')
    expect(routeFromPathname('/map/%09/evil.example', '/map')).toBe('/%09/evil.example')
  })
})

// Both of these went in when `hrefFor`/`pathHrefFor` moved onto `query.ts`, and both were checked
// by reintroducing their defect against the suite as it stood: the whole 457-test lane stayed
// green for each, so neither property was covered before.
describe('hrefFor and pathHrefFor on the shared query editor', () => {
  /**
   * ⚠ The trap the move had to avoid: an editor that answers `''` when nothing changes reads as
   * "leave the URL alone", which is right for a caller clearing a parameter it may not find. But
   * `hrefFor` feeds `createHref` for every `<Link>`, and a link to the route already on screen is
   * the commonest case in the whole app, so `''` there blanks every self-link's href.
   */
  it('still returns a URL when the route is already the current one', () => {
    const href = 'https://host.example/p?atlas=/gb/london'

    expect(hrefFor(href, '/gb/london')).toBe(href)
    expect(pathHrefFor('https://host.example/m/gb', '/gb', '/m')).toBe('https://host.example/m/gb')
  })

  /**
   * The improvement the move buys. The old `readable()` pass ran `%2F`→`/`
   * and `%2C`→`,` over the whole query to repair `searchParams.set`'s
   * re-serialization. That pass also rewrote a host's own pairs, and never
   * recovered their `%20`, which `set` had already turned into `+`.
   */
  it('leaves the host’s own encoding byte-identical, `%20` and `%2F` alike', () => {
    expect(hrefFor('https://host.example/p?keep=a%20b&path=x%2Fy', '/gb/london')).toBe(
      'https://host.example/p?keep=a%20b&path=x%2Fy&atlas=/gb/london',
    )
    expect(pathHrefFor('https://host.example/m/gb?keep=a%20b', '/nl?sort=soonest', '/m')).toBe(
      'https://host.example/m/nl?keep=a%20b&atlas=sort%3Dsoonest',
    )
  })
})

describe('pathHrefFor', () => {
  const PAGE = 'https://wemeditate.com/map/gb?utm_source=news'

  it('composes an absolute URL under the prefix', () => {
    expect(pathHrefFor(PAGE, '/nl/amsterdam', '/map')).toBe(
      'https://wemeditate.com/map/nl/amsterdam?utm_source=news',
    )
  })

  it('keeps the host’s foreign params — the audience for this feature runs WordPress', () => {
    expect(pathHrefFor('https://host.example/m/gb?p=123', '/nl', '/m')).toContain('p=123')
  })

  it('writes the route’s query into ?atlas=, replacing any previous value', () => {
    const href = pathHrefFor(
      'https://host.example/m/search?atlas=sort=distance',
      '/search?sort=soonest',
      '/m',
    )

    expect(href).toContain('atlas=sort%3Dsoonest')
    expect(href).not.toContain('distance')
  })

  it('drops the parameter entirely when the new route carries no query', () => {
    expect(pathHrefFor('https://host.example/m/search?atlas=q=Lille', '/nl', '/m')).not.toContain(
      'atlas=',
    )
  })

  // ⚠ The whole point of the change: a host's parameters are not ours in EITHER mode now. The
  // previous design claimed twelve names on their pages, and got the list wrong.
  it.each(['q', 'sort', 'region', 'format', 'days', 'locale', 'utm_source', 'p'])(
    'leaves the host’s ?%s= alone',
    (key) => {
      expect(pathHrefFor(`https://host.example/m/gb?${key}=x`, '/nl', '/m')).toContain(`${key}=x`)
    },
  )

  describe('with a home view', () => {
    const PAGE = 'https://host.example/locatelessons'

    it('writes the bare page for the home view, and keeps its query in the parameter', () => {
      expect(pathHrefFor(`${PAGE}/nl/amsterdam`, '/nl', '/locatelessons', '/nl')).toBe(PAGE)
      expect(pathHrefFor(PAGE, '/nl?days=2', '/locatelessons', '/nl')).toBe(
        `${PAGE}?atlas=days%3D2`,
      )
    })

    it('spells the world list /world, and leaves a deeper route alone', () => {
      expect(pathHrefFor(PAGE, '/', '/locatelessons', '/nl')).toBe(`${PAGE}/world`)
      expect(pathHrefFor(PAGE, '/nl/amsterdam', '/locatelessons', '/nl')).toBe(
        `${PAGE}/nl/amsterdam`,
      )
    })

    it('spells the world list with a query of its own under /world', () => {
      expect(pathHrefFor(PAGE, '/?days=2', '/locatelessons', '/nl')).toBe(
        `${PAGE}/world?atlas=days%3D2`,
      )
    })

    it('keeps the trailing slash of the page it is already on', () => {
      expect(pathHrefFor(`${PAGE}/`, '/nl', '/locatelessons', '/nl')).toBe(`${PAGE}/`)
    })
  })

  it('roots correctly at the prefix itself', () => {
    expect(pathHrefFor('https://wemeditate.com/map/gb', '/', '/map')).toBe(
      'https://wemeditate.com/map',
    )
  })

  it('returns empty for a URL that will not parse, like its query counterpart', () => {
    expect(pathHrefFor('not a url', '/nl', '/map')).toBe('')
  })

  // ⚠ `safePath` inspects the first two characters, so a CMS-authored `/../../wp-admin` is
  // "site-relative" by its rules — and the URL parser then resolves the dot segments and walks the
  // href out of the mount subtree onto an unrelated page of the host's own site.
  it.each(['/../../wp-admin', '/%2e%2e/%2e%2e/wp-admin', '/../'])(
    'refuses a route that escapes the mount subtree: %j',
    (route) => {
      expect(pathHrefFor('https://host.example/map/gb', route, '/map')).toBe('')
    },
  )

  it('still allows the prefix itself and everything genuinely under it', () => {
    expect(pathHrefFor('https://host.example/map/gb', '/', '/map')).toBe('https://host.example/map')
    expect(pathHrefFor('https://host.example/map/gb', '/nl/x', '/map')).toBe(
      'https://host.example/map/nl/x',
    )
  })

  it('carries a filter through ?atlas=, without touching a host param of the same name', () => {
    const href = pathHrefFor(
      'https://host.example/m/search?format=online',
      '/search?format=weekly',
      '/m',
    )

    // Ours is inside the parameter. Theirs is left exactly where it was.
    expect(href).toContain('atlas=format%3Dweekly')
    expect(href).toContain('format=online')
  })
})

describe('homeRouteFor', () => {
  it('is the script default, ahead of the home region', () => {
    expect(homeRouteFor({ route: '/gb', region: '/nl' })).toBe('/gb')
  })

  it('falls back to the home region when the script names no default', () => {
    expect(homeRouteFor({ region: '/nl' })).toBe('/nl')
  })

  it('is nothing for a host with neither', () => {
    expect(homeRouteFor({})).toBeUndefined()
  })

  it('treats the world list, spelled either way, as no default, so the region applies', () => {
    expect(homeRouteFor({ route: '/', region: '/nl' })).toBe('/nl')
    expect(homeRouteFor({ route: WORLD_ROUTE, region: '/nl' })).toBe('/nl')
    expect(homeRouteFor({ route: '/', region: '/' })).toBeUndefined()
  })
})

describe('homeRegionOf', () => {
  it('reads the resolved region’s path, and nothing from an unresolved one', () => {
    expect(homeRegionOf({ region: { webPath: '/nl' } })).toBe('/nl')
    expect(homeRegionOf({ region: 12 })).toBeUndefined()
    expect(homeRegionOf({ region: { webPath: '//evil.example' } })).toBeUndefined()
    expect(homeRegionOf(undefined)).toBeUndefined()
  })
})

describe('spellingToRoute', () => {
  it('reads the bare page as the home view, or as nothing without one', () => {
    expect(spellingToRoute(undefined, '/nl')).toEqual({ route: '/nl', alias: false })
    expect(spellingToRoute(undefined, undefined)).toEqual({ route: undefined, alias: false })
  })

  it('reads /world as the world list, and asks a home-less page to write it back as bare', () => {
    expect(spellingToRoute('/world', '/nl')).toEqual({ route: '/', alias: false })
    expect(spellingToRoute('/world', undefined)).toEqual({ route: '/', alias: true })
  })

  it('reads the home view spelled out as itself, as an alias to fold', () => {
    expect(spellingToRoute('/nl', '/nl')).toEqual({ route: '/nl', alias: true })
    expect(spellingToRoute('/nl/amsterdam', '/nl')).toEqual({
      route: '/nl/amsterdam',
      alias: false,
    })
  })

  it('reads the root as the home view, and keeps a query the URL carries', () => {
    expect(spellingToRoute('/', '/nl')).toMatchObject({ route: '/nl' })
    expect(spellingToRoute('/?days=2', '/nl')).toMatchObject({ route: '/nl?days=2' })
    expect(spellingToRoute('/world?days=2', '/nl')).toMatchObject({ route: '/?days=2' })
  })
})

describe('liftAppSearch', () => {
  const PAGE = 'https://sahajatlas.com/search'
  const routeOf = (href: string | undefined) =>
    href === undefined ? undefined : new URL(href).searchParams.get(ROUTE_PARAM)

  it("moves an app's plain search into ?atlas=, leaving the page's own parameters", () => {
    const lifted = liftAppSearch(
      `${PAGE}?center=-0.1276,51.5072&bbox=-0.51,51.28,0.33,51.69&q=London&cc=GB&key=k&theme=light`,
    )
    const url = new URL(lifted!)

    expect(url.pathname).toBe('/search')
    expect(new URLSearchParams(routeOf(lifted)!)).toEqual(
      new URLSearchParams('center=-0.1276,51.5072&bbox=-0.51,51.28,0.33,51.69&q=London&cc=GB'),
    )
    expect(url.searchParams.get('key')).toBe('k')
    expect(url.searchParams.get('theme')).toBe('light')
    for (const name of ['center', 'bbox', 'q', 'cc']) expect(url.searchParams.has(name)).toBe(false)
  })

  it('lifts a center alone, spelled as the router spells it', () => {
    expect(routeOf(liftAppSearch(`${PAGE}?center=10,20&theme=light`))).toBe('center=10,20')
  })

  it('leaves a link that already carries ?atlas= alone', () => {
    expect(liftAppSearch(`${PAGE}?atlas=q%3DParis&q=London`)).toBeUndefined()
  })

  it('leaves every other page alone', () => {
    expect(liftAppSearch('https://sahajatlas.com/gb/london?q=London')).toBeUndefined()
    expect(liftAppSearch('https://sahajatlas.com/?center=1,2')).toBeUndefined()
  })

  it('answers undefined when there is nothing to move', () => {
    expect(liftAppSearch(`${PAGE}?key=k&theme=light`)).toBeUndefined()
    expect(liftAppSearch('not a url')).toBeUndefined()
  })
})
