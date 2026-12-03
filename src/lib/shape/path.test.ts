import { describe, it, expect } from 'vitest'

import {
  RESERVED_SLUGS,
  addClassPath,
  baseStackEntry,
  noPlaceSearch,
  placeFiltersPath,
  placePathsOf,
  placedPathname,
  childRoute,
  correctionPath,
  isSubmitEntry,
  isSubmitOverlay,
  placeInStack,
  submitPanelTitleKey,
  submitTitleKey,
  isCanonicalPath,
  listResetKey,
  nearestKnownRegion,
  parentOf,
  parseBounds,
  parseCenter,
  placeSearchPath,
  resolvePath,
  resolveStack,
  safePath,
  topViewKey,
  viewLayerKey,
} from './path'

describe('safePath', () => {
  it('accepts a site-relative path', () => {
    expect(safePath('/belgium/flanders')).toBe('/belgium/flanders')
    expect(safePath('/507')).toBe('/507')
  })

  it('rejects scheme, protocol-relative, relative, empty, and nullish', () => {
    expect(safePath('javascript:alert(1)')).toBeUndefined()
    expect(safePath('https://evil.example')).toBeUndefined()
    expect(safePath('//evil.example')).toBeUndefined()
    expect(safePath('belgium')).toBeUndefined()
    expect(safePath('')).toBeUndefined()
    expect(safePath(null)).toBeUndefined()
    expect(safePath(undefined)).toBeUndefined()
  })

  it('rejects a backslash second character, which browsers normalise to a slash', () => {
    // The standalone BrowserRouter build would render `<a href="/\evil.example">`, and
    // Chrome resolves that to `https://evil.example` on a middle-click or copy-link.
    expect(safePath('/\\evil.example')).toBeUndefined()
    expect(safePath('/\\\\evil.example')).toBeUndefined()
    // A backslash deeper in the path is just a character in a slug.
    expect(safePath('/be/anna\\maria')).toBe('/be/anna\\maria')
  })

  it('rejects tab, LF and CR in that position — the URL parser strips them first', () => {
    // The non-obvious one. WHATWG strips ASCII tab/LF/CR *before* parsing, so each of
    // these is read as `//evil.example` and resolves off-origin — a guard that only
    // looked at the character after the leading slash would pass all six.
    for (const ws of ['\t', '\n', '\r']) {
      expect(safePath(`/${ws}/evil.example`)).toBeUndefined()
      expect(safePath(`/${ws}\\evil.example`)).toBeUndefined()
    }

    // Deeper in the path these are just characters, like the backslash above.
    expect(safePath('/be/anna\tmaria')).toBe('/be/anna\tmaria')
  })
})

describe('parentOf', () => {
  it('drops the last segment (region → parent, event → its region page)', () => {
    expect(parentOf('/belgium/flanders')).toBe('/belgium')
    expect(parentOf('/belgium/flanders/antwerpen/downtown-hall/507')).toBe(
      '/belgium/flanders/antwerpen/downtown-hall',
    )
  })

  it('is undefined for a single-segment (top-level) path', () => {
    expect(parentOf('/belgium')).toBeUndefined()
    expect(parentOf('/507')).toBeUndefined()
    expect(parentOf('/')).toBeUndefined()
  })
})

describe('childRoute', () => {
  it('nests a child id/slug under a parent path (inverse of parentOf)', () => {
    expect(childRoute('/belgium/flanders/antwerpen', 507)).toBe('/belgium/flanders/antwerpen/507')
    expect(childRoute('/belgium', 'flanders')).toBe('/belgium/flanders')
    expect(parentOf(childRoute('/india/pune', 507))).toBe('/india/pune')
  })

  it('nests under the root without writing a protocol-relative path', () => {
    expect(childRoute('/', 507)).toBe('/507')
  })
})

describe('isCanonicalPath', () => {
  it('treats a percent-encoded pathname as equal to its decoded target', () => {
    expect(isCanonicalPath('/belgium/li%C3%A8ge', '/belgium/liège')).toBe(true)
  })

  it('is false when the paths genuinely differ (legacy flat URL)', () => {
    expect(isCanonicalPath('/areas/antwerpen', '/belgium/flanders/antwerpen')).toBe(false)
  })

  it('does not throw on a malformed percent escape', () => {
    expect(isCanonicalPath('/foo%', '/foo%')).toBe(true)
  })

  it('costs a malformed escape its own segment, not the whole path', () => {
    expect(isCanonicalPath('/belgium/li%C3%A8ge/bad%', '/belgium/liège/bad%')).toBe(true)
  })
})

describe('resolvePath', () => {
  it('resolves a numeric terminal to an event id at any depth (incl. legacy flat)', () => {
    expect(resolvePath('/507')).toEqual({ kind: 'event', id: 507 })
    expect(resolvePath('/belgium/flanders/antwerpen/downtown-hall/507')).toEqual({
      kind: 'event',
      id: 507,
    })
    expect(resolvePath('/events/507')).toEqual({ kind: 'event', id: 507 })
  })

  it('resolves a non-numeric terminal to a region slug (region- and venue-optional)', () => {
    expect(resolvePath('/belgium')).toEqual({ kind: 'region', slug: 'belgium' })
    expect(resolvePath('/belgium/antwerpen')).toEqual({ kind: 'region', slug: 'antwerpen' })
    expect(resolvePath('/belgium/flanders/antwerpen')).toEqual({
      kind: 'region',
      slug: 'antwerpen',
    })
    expect(resolvePath('/areas/antwerpen')).toEqual({ kind: 'region', slug: 'antwerpen' })
  })

  it('returns null for the root (no region/event segment)', () => {
    expect(resolvePath('/')).toBeNull()
    expect(resolvePath('')).toBeNull()
  })

  it('decodes an encoded terminal slug', () => {
    expect(resolvePath('/belgium/li%C3%A8ge')).toEqual({ kind: 'region', slug: 'liège' })
  })

  it('does not throw on a malformed percent escape', () => {
    expect(resolvePath('/foo%')).toEqual({ kind: 'region', slug: 'foo%' })
  })
})

describe('resolveStack', () => {
  it('is empty for the root (CountriesView is the implicit base)', () => {
    expect(resolveStack('/')).toEqual([])
    expect(resolveStack('')).toEqual([])
  })

  it('returns one entry per segment for a nested region → event path', () => {
    expect(resolveStack('/india/pune/507')).toEqual([
      { kind: 'region', slug: 'india', path: '/india' },
      { kind: 'region', slug: 'pune', path: '/india/pune' },
      { kind: 'event', id: 507, path: '/india/pune/507' },
    ])
  })

  it('appends a register entry over the parent event', () => {
    expect(resolveStack('/india/pune/507/register')).toEqual([
      { kind: 'region', slug: 'india', path: '/india' },
      { kind: 'region', slug: 'pune', path: '/india/pune' },
      { kind: 'event', id: 507, path: '/india/pune/507' },
      { kind: 'register', eventPath: '/india/pune/507', path: '/india/pune/507/register' },
    ])
  })

  // The share drawer is gone, and an old `/share` link opens its class.
  it('resolves a retired share segment to its event', () => {
    expect(resolveStack('/507/share')).toEqual([{ kind: 'event', id: 507, path: '/507' }])
  })

  it('opens the add-a-class flow with no place, or over the region it was opened from', () => {
    expect(resolveStack('/add')).toEqual([{ kind: 'add', regionSlug: null, path: '/add' }])
    expect(resolveStack('/gb/london/add').at(-1)).toEqual({
      kind: 'add',
      regionSlug: 'london',
      path: '/gb/london/add',
    })
    // Over anything but a region — the search list, say — there is no place in context.
    expect(resolveStack('/search/add').at(-1)).toEqual({
      kind: 'add',
      regionSlug: null,
      path: '/search/add',
    })
  })

  it('opens a correction over the class it corrects', () => {
    expect(resolveStack('/india/pune/507/correct').at(-1)).toEqual({
      kind: 'correct',
      eventPath: '/india/pune/507',
      path: '/india/pune/507/correct',
    })
  })

  it('never reads add or correct as a region slug', () => {
    expect(RESERVED_SLUGS.has('add')).toBe(true)
    expect(RESERVED_SLUGS.has('correct')).toBe(true)
    expect(resolveStack('/ADD')[0]?.kind).toBe('add')
  })

  it('owns /search', () => {
    expect(resolveStack('/search')).toEqual([{ kind: 'search', path: '/search' }])
  })

  // The calendar's two views are two routes since #576, so nothing has to detect which one an
  // address means: the entry carries it, and every reader of the stack already holds the answer.
  it('owns /calendar, carrying the view the route names', () => {
    expect(resolveStack('/calendar')).toEqual([
      { kind: 'calendar', path: '/calendar', view: 'month' },
    ])
    expect(resolveStack('/calendar/week')).toEqual([
      { kind: 'calendar', path: '/calendar/week', view: 'week' },
    ])
  })

  // The Week moves the calendar's own entry rather than adding one, so a filter overlay still
  // finds the calendar beneath it (`isFilterOverlay` reads `at(-2)`).
  it('stacks filters over the Week without a drawer of its own', () => {
    expect(resolveStack('/calendar/week/filters')).toEqual([
      { kind: 'calendar', path: '/calendar/week', view: 'week' },
      { kind: 'filters', path: '/calendar/week/filters' },
    ])
  })

  // `week` is the calendar's word alone. Anywhere else it names nothing, and `RESERVED_SLUGS`
  // keeps it from reading as a region slug on either side of the wire.
  it('resolves no drawer for the word anywhere but under the calendar', () => {
    expect(resolveStack('/week')).toEqual([])
    expect(resolveStack('/gb/week')).toEqual([{ kind: 'region', slug: 'gb', path: '/gb' }])
    expect(resolveStack('/search/week')).toEqual([{ kind: 'search', path: '/search' }])
  })

  it('owns /filters, stacking it over the search view when nested', () => {
    expect(resolveStack('/filters')).toEqual([{ kind: 'filters', path: '/filters' }])
    expect(resolveStack('/search/filters')).toEqual([
      { kind: 'search', path: '/search' },
      { kind: 'filters', path: '/search/filters' },
    ])
  })

  it('owns /…/online, carrying the parent region slug', () => {
    expect(resolveStack('/canada/ontario/online')).toEqual([
      { kind: 'region', slug: 'canada', path: '/canada' },
      { kind: 'region', slug: 'ontario', path: '/canada/ontario' },
      { kind: 'online', regionSlug: 'ontario', path: '/canada/ontario/online' },
    ])
    // An event opened from the online drawer nests under it.
    expect(resolveStack('/canada/ontario/online/507').at(-1)).toEqual({
      kind: 'event',
      id: 507,
      path: '/canada/ontario/online/507',
    })
  })

  it('skips legacy prefixes so a legacy URL is just its terminal entity', () => {
    expect(resolveStack('/events/507')).toEqual([{ kind: 'event', id: 507, path: '/events/507' }])
    expect(resolveStack('/areas/antwerpen')).toEqual([
      { kind: 'region', slug: 'antwerpen', path: '/areas/antwerpen' },
    ])
  })

  it('skips the /preview boot route (no drawer — it names no document)', () => {
    expect(resolveStack('/preview')).toEqual([])
  })

  it('decodes a region slug but keeps the path encoded (matches the address bar)', () => {
    expect(resolveStack('/belgium/li%C3%A8ge')).toEqual([
      { kind: 'region', slug: 'belgium', path: '/belgium' },
      { kind: 'region', slug: 'liège', path: '/belgium/li%C3%A8ge' },
    ])
  })
})

describe('parseBounds', () => {
  it('reads four finite numbers, and nothing else', () => {
    expect(parseBounds('-0.51,51.28,0.33,51.69')).toEqual([-0.51, 51.28, 0.33, 51.69])
    expect(parseBounds('-0.51,51.28,0.33')).toBeUndefined()
    expect(parseBounds('a,b,c,d')).toBeUndefined()
    expect(parseBounds(null)).toBeUndefined()
  })
})

describe('parseCenter', () => {
  it('decodes a `lng,lat` pair', () => {
    expect(parseCenter('-0.1276,51.5072')).toEqual([-0.1276, 51.5072])
  })

  it('rejects anything that is not two finite numbers', () => {
    expect(parseCenter(null)).toBeUndefined()
    expect(parseCenter('')).toBeUndefined()
    expect(parseCenter('here')).toBeUndefined()
    expect(parseCenter('1')).toBeUndefined()
  })

  it('rejects out-of-range coordinates rather than handing them to Mapbox', () => {
    // `LngLat` throws outside ±90 latitude, and this value reaches `flyTo` straight
    // from the URL — so a crafted `?center` would take the whole widget down to the
    // error boundary inside somebody else's page.
    expect(parseCenter('0,1000')).toBeUndefined()
    expect(parseCenter('0,-91')).toBeUndefined()
    expect(parseCenter('181,0')).toBeUndefined()
    // The extremes themselves are legitimate.
    expect(parseCenter('180,90')).toEqual([180, 90])
    expect(parseCenter('-180,-90')).toEqual([-180, -90])
  })
})

describe('placedPathname', () => {
  const pathOf = placePathsOf([
    { slug: 'gb', webPath: '/gb' },
    { slug: 'south-east', webPath: '/gb/south-east' },
    { slug: 'london', webPath: '/gb/south-east/london' },
  ])

  // A place opens by its last slug, so an old address still shows London. What sits behind it
  // must be the UK at /gb, not a /united-kingdom page that doesn't exist.
  it('swaps a typed ancestry for the real one, keeping what follows the place', () => {
    expect(placedPathname('/united-kingdom/south-east/london', pathOf)).toBe(
      '/gb/south-east/london',
    )
    expect(placedPathname('/united-kingdom/south-east/london/717/register', pathOf)).toBe(
      '/gb/south-east/london/717/register',
    )
    expect(placedPathname('/london', pathOf)).toBe('/gb/south-east/london')
  })

  it('leaves a real address, an unknown place, and an unloaded tree alone', () => {
    expect(placedPathname('/gb/south-east/london', pathOf)).toBe('/gb/south-east/london')
    expect(placedPathname('/nowhere/atlantis', pathOf)).toBe('/nowhere/atlantis')
    expect(placedPathname('/united-kingdom/south-east/london')).toBe(
      '/united-kingdom/south-east/london',
    )
    expect(placedPathname('/search', pathOf)).toBe('/search')
  })
})

describe('nearestKnownRegion', () => {
  // The region tree a viewer's session has cached. `atlantis` and the dead venue are
  // deliberately absent — those are the slugs that 404'd in the first place.
  const known = new Set(['gb', 'cambridgeshire', 'india', 'fr', 'nouvelle-aquitaine'])

  it('drops the failing terminal before walking — that entry IS what threw', () => {
    // /gb/cambridgeshire/atlantis 404s on `atlantis`. Offering it back would
    // repeat the failure, so the walk starts one above it.
    expect(nearestKnownRegion('/gb/cambridgeshire/atlantis', known)).toBe('cambridgeshire')
  })

  it("steps over a register/share segment to the event's region", () => {
    // The load-bearing case: `parentOf` here yields the dead event path, so a parent-based
    // recovery would hand the viewer a second dead link.
    expect(nearestKnownRegion('/gb/cambridgeshire/999999/register', known)).toBe('cambridgeshire')
    expect(nearestKnownRegion('/gb/cambridgeshire/999999/share', known)).toBe('cambridgeshire')
    expect(nearestKnownRegion('/india/register', known)).toBe('india')
  })

  it('steps over slugs the tree no longer carries', () => {
    // A renamed venue between the country and the event — skipped, not offered.
    expect(nearestKnownRegion('/gb/renamed-venue/999999', known)).toBe('gb')
  })

  it('returns undefined when nothing in the chain resolves', () => {
    expect(nearestKnownRegion('/999999', known)).toBeUndefined()
    expect(nearestKnownRegion('/atlantis', known)).toBeUndefined()
    expect(nearestKnownRegion('/', known)).toBeUndefined()
    expect(nearestKnownRegion('/unknown-a/unknown-b', known)).toBeUndefined()
  })

  it('never throws, whatever the path or the set', () => {
    // Runs inside an error fallback, where a throw blanks the widget on a host page.
    for (const path of ['', '//', '/%E0%A4%A', '/a/'.repeat(200)]) {
      expect(() => nearestKnownRegion(path, known)).not.toThrow()
    }

    expect(nearestKnownRegion('/gb/cambridgeshire/atlantis', new Set())).toBeUndefined()
  })
})

describe('listResetKey', () => {
  const key = (search: string) => listResetKey(new URLSearchParams(search))

  it('ignores ?q — the place name is not part of the query', () => {
    // Near me names the place it found just after navigating. Keying the results boundary on
    // the raw query string would retry a failing query for a label.
    expect(key('center=0,0&q=Cam')).toBe(key('center=0,0&q=Cambridge'))
    expect(key('center=0,0&q=Cam')).toBe(key('center=0,0'))
  })

  it('changes when what is actually queried changes', () => {
    const base = key('center=0,0')

    expect(key('center=4.35,50.85')).not.toBe(base) // a new place
    expect(key('center=0,0&format=online')).not.toBe(base) // a filter
    expect(key('center=0,0&all=1')).not.toBe(base) // the distance cap dismissed
    expect(key('center=0,0&cc=GB')).not.toBe(base) // the searched country
  })

  it('is order-independent, so param reshuffling is not a reset', () => {
    expect(key('center=0,0&format=online')).toBe(key('format=online&center=0,0'))
  })

  it('handles the bare search with no params', () => {
    expect(key('')).toBe('')
    expect(key('q=anything')).toBe('')
  })
})

describe('placeSearchPath', () => {
  const query = (path: string) => new URLSearchParams(path.split('?')[1])
  const CENTRE: [number, number] = [4.9, 52.37]

  it('writes the searched location', () => {
    const params = query(placeSearchPath(new URLSearchParams(), { center: CENTRE }))

    expect(params.get('center')).toBe('4.9,52.37')
  })

  it('carries the active filters and sort across the re-search', () => {
    const params = query(
      placeSearchPath(new URLSearchParams('format=online&sort=soonest'), { center: CENTRE }),
    )

    expect(params.get('format')).toBe('online')
    expect(params.get('sort')).toBe('soonest')
  })

  // This goes through `preserveSearchState`, instead of copying the
  // previous params, because a stale `?cc` offers the wrong country's
  // website on an empty result set, and a stale `?q` labels the new results
  // with the old place.
  // United Kingdom, then Tuesday, then Prague: the new place replaces the country, or the search
  // looks for Prague inside the United Kingdom and finds nothing.
  it('drops a region chosen earlier, keeping the other filters', () => {
    const params = query(
      placeSearchPath(new URLSearchParams('region=gb&days=2'), { center: CENTRE }),
    )

    expect(params.get('region')).toBeNull()
    expect(params.get('days')).toBe('2')
  })

  it('drops the previous searched location rather than merging onto it', () => {
    const params = query(
      placeSearchPath(new URLSearchParams('q=Paris&center=2.35,48.85&bbox=1,2,3,4&cc=FR'), {
        center: CENTRE,
      }),
    )

    expect(params.get('center')).toBe('4.9,52.37')
    expect(params.get('q')).toBeNull()
    expect(params.get('bbox')).toBeNull()
    expect(params.get('cc')).toBeNull()
  })

  it('writes the optional parts only when they are given', () => {
    const withAll = query(
      placeSearchPath(new URLSearchParams(), {
        q: 'Amsterdam, Netherlands',
        center: CENTRE,
        bbox: [4.7, 52.2, 5.1, 52.5],
        countryCode: 'NL',
      }),
    )

    expect(withAll.get('q')).toBe('Amsterdam, Netherlands')
    expect(withAll.get('bbox')).toBe('4.7,52.2,5.1,52.5')
    expect(withAll.get('cc')).toBe('NL')
  })

  // The device-fix shape: coordinates and a frame, with no place name and no country yet.
  it('omits q and cc entirely when the caller has neither', () => {
    const path = placeSearchPath(new URLSearchParams(), {
      center: CENTRE,
      bbox: [4.7, 52.2, 5.1, 52.5],
    })

    expect(path.startsWith('/search?')).toBe(true)
    expect(path).not.toContain('q=')
    expect(path).not.toContain('cc=')
  })

  // `?bbox` is what stops `frameSearch` falling through to the pinpoint `EVENT_ZOOM` on a bare
  // centre, so its wire format has to stay the four numbers `parseBounds` accepts.
  it('writes a bbox as four comma-separated numbers', () => {
    const bbox = query(
      placeSearchPath(new URLSearchParams(), { center: CENTRE, bbox: [4.7, 52.2, 5.1, 52.5] }),
    ).get('bbox')

    expect(bbox?.split(',').map(Number).filter(Number.isFinite)).toHaveLength(4)
  })
})

describe('topViewKey', () => {
  it('is the root for the base view', () => {
    expect(topViewKey('/')).toBe('/')
  })

  it('is the deepest entry for an ordinary stack', () => {
    expect(topViewKey('/india/pune/507')).toBe('/india/pune/507')
    expect(topViewKey('/search')).toBe('/search')
  })

  // The whole reason this is not a `location.pathname` comparison: a trailing `filters` over
  // the calendar is a modal overlay, so the base drawer is still the calendar and its framing
  // must keep running. Peeling it is `isFilterOverlay`'s rule, reached via `baseStackEntry`.
  it('peels a filter overlay off the calendar in map mode', () => {
    expect(topViewKey('/calendar/filters')).toBe('/calendar')
  })

  // Map-less renders no overlay — there the trailing entry IS the view, so nothing is peeled.
  it('does not peel it in the map-less build', () => {
    expect(topViewKey('/calendar/filters', false)).toBe('/calendar/filters')
  })

  // Filters over anything else is a stacked view, not an overlay, in either build.
  it('does not peel filters that are not over the calendar', () => {
    expect(topViewKey('/search/filters')).toBe('/search/filters')
  })

  // The calendar's two views are one drawer the visitor switches inside, so the key must not
  // move with them — a changed key cross-fades the drawer and re-frames the camera (#576).
  it('is the calendar for either of its views, and for a filter overlay over the Week', () => {
    expect(topViewKey('/calendar/week')).toBe('/calendar')
    expect(topViewKey('/calendar')).toBe('/calendar')
    expect(topViewKey('/calendar/week')).toBe(topViewKey('/calendar'))
    expect(topViewKey('/calendar/week/filters')).toBe('/calendar')
  })

  // The property the camera guard rests on: leaving a view changes the key, so an exiting
  // view can tell that it no longer owns the camera.
  it('changes when the visitor leaves a view', () => {
    expect(topViewKey('/search')).not.toBe(topViewKey('/india/pune/507'))
  })

  // ...and a re-search does NOT change it, which is why the guard cannot be "did the location
  // change": the same SearchView must re-frame when `?center` moves.
  it('is unchanged by a re-search on the same view', () => {
    expect(topViewKey('/search')).toBe(topViewKey('/search'))
  })
})

describe('the add-a-class routes', () => {
  it('builds the add path under a region, or at the root', () => {
    expect(addClassPath('/gb/london')).toBe('/gb/london/add')
    expect(addClassPath()).toBe('/add')
    expect(addClassPath('/')).toBe('/add')
  })

  it('builds the correction path over an event', () => {
    expect(correctionPath('/gb/oxford/507')).toBe('/gb/oxford/507/correct')
  })

  it('tells the flow routes from every other entry', () => {
    expect(isSubmitEntry(resolveStack('/add')[0])).toBe(true)
    expect(isSubmitEntry(resolveStack('/507/correct').at(-1))).toBe(true)
    expect(isSubmitEntry(resolveStack('/507/register').at(-1))).toBe(false)
    expect(isSubmitEntry(undefined)).toBe(false)
  })

  it('keeps the page under the flow with a map, and makes the flow the view without one', () => {
    const stack = resolveStack('/gb/london/add')

    expect(isSubmitOverlay(stack, true)).toBe(true)
    expect(baseStackEntry(stack, true)?.path).toBe('/gb/london')
    expect(isSubmitOverlay(stack, false)).toBe(false)
    expect(baseStackEntry(stack, false)?.kind).toBe('add')
    expect(baseStackEntry(resolveStack('/add'), true)).toBeUndefined()
    expect(baseStackEntry(resolveStack('/gb/oxford/507/correct'), true)?.kind).toBe('event')
  })

  it('finds the deepest place on screen, and none off a place', () => {
    expect(placeInStack(resolveStack('/gb/south-east/london'))?.path).toBe('/gb/south-east/london')
    expect(placeInStack(resolveStack('/gb/london/507'))?.path).toBe('/gb/london')
    expect(placeInStack(resolveStack('/'))).toBeUndefined()
    expect(placeInStack(resolveStack('/search'))).toBeUndefined()
    expect(placeInStack(resolveStack('/calendar'))).toBeUndefined()
  })

  it('titles each flow by its kind', () => {
    expect(submitTitleKey('add')).toBe('submit.chrome.title_add')
    expect(submitTitleKey('correct')).toBe('submit.chrome.title_correct')
  })

  it("titles a correction's first screen with its question, and every other screen by the flow", () => {
    expect(submitPanelTitleKey('correct', 'fix')).toBe('submit.fix.title')
    expect(submitPanelTitleKey('correct', 'when')).toBe('submit.chrome.title_correct')
    expect(submitPanelTitleKey('correct', null)).toBe('submit.chrome.title_correct')
    expect(submitPanelTitleKey('add', 'fix')).toBe('submit.chrome.title_add')
  })
})

describe('viewLayerKey', () => {
  it('keeps the filter drawer one layer when Near me moves it onto a search', () => {
    const over = (pathname: string) => viewLayerKey(baseStackEntry(resolveStack(pathname), false))

    expect(over('/filters')).toBe(over('/search/filters'))
    expect(over('/search')).not.toBe(over('/search/filters'))
  })
})

describe('the filter drawer over a place search', () => {
  const params = new URLSearchParams('days=2&region=gb&q=Leeds&center=-1.5,53.8')

  it('moves the drawer onto the new place, keeping the answers and dropping the region', () => {
    expect(placeFiltersPath(params, { center: [-0.128, 51.507], q: 'London' })).toBe(
      '/search/filters?days=2&q=London&center=-0.128%2C51.507',
    )
  })

  it('drops the place and the region, keeping the answers', () => {
    expect(noPlaceSearch(params)).toBe('days=2')
  })
})
