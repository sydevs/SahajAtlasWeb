// @vitest-environment jsdom
//
// A link to the retired atlas, from the host page's URL to the one the widget leaves there. The
// lookup happens above the router, so nothing below `LegacyLinks` can see it go wrong: read as a
// route, the old number opens another class, and every other gate stays green.
import type { LoaderConfig } from '@/loader/config'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Widget from '@/Widget'
import atlasAuth from '@/config/api/auth'
import embed, { DEFAULT_EMBED_CONFIG } from '@/config/embed'
import { queryClient } from '@/config/query-client'
import { legacyRecord } from '@/legacy-links'
import { paginated, sahajCloud } from '@/mocks/sahajcloud'

vi.mock('@/App', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/App')>()),
  default: () => <p>the app</p>,
}))

const CLASS_PATH = '/br/minas-gerais/brumadinho/1788'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

let container: HTMLDivElement
/** Every record lookup the widget sent: its collection, then the values it matched on. */
let lookups: string[]
let answer: () => Promise<Response>

const found = (webPath: string) => async () => Response.json(paginated([{ id: 1788, webPath }]))

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  lookups = []
  answer = found(CLASS_PATH)
  // The real client retries a failed read once, after a backoff these cases would wait out.
  queryClient.setDefaultOptions({ queries: { retry: false } })

  vi.stubGlobal(
    'fetch',
    vi.fn((input: URL | string) => {
      const url = new URL(input.toString())

      const matched = [...url.searchParams].filter(([name]) => name.startsWith('where['))

      if (matched.length === 0) return Promise.reject(new Error('no network in this lane'))

      lookups.push([url.pathname.split('/').at(-1), ...matched.map(([, value]) => value)].join(' '))

      return answer()
    }),
  )
})

afterEach(() => {
  container.remove()
  queryClient.clear()
  atlasAuth.apiKey = null
  embed.config = DEFAULT_EMBED_CONFIG
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Opens `url` on the host page, lets the widget settle, and returns the address it leaves. */
const open = async (url: string, config: Partial<LoaderConfig> = {}) => {
  window.history.replaceState(null, '', url)
  embed.config = { ...DEFAULT_EMBED_CONFIG, key: 'sy-test-key', map: false, ...config }

  const root = createRoot(container)

  await act(async () => {
    root.render(<Widget />)
  })
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(container.textContent).toContain('the app')
  })

  const { pathname, search, hash } = window.location

  await act(async () => root.unmount())

  return `${pathname}${search}${hash}`
}

describe('a link to the retired atlas', () => {
  it('opens the class its old number was imported as', async () => {
    expect(await open('/classes?p=1#!/events/1394')).toBe(`/classes?p=1&atlas=${CLASS_PATH}`)
    expect(lookups).toEqual(['events 1394'])
  })

  it('does so under path routing too', async () => {
    expect(await open('/map/#/!/events/1394', { routing: 'path', base: '/map' })).toBe(
      `/map${CLASS_PATH}`,
    )
  })

  // Countries, regions and areas each numbered their own rows, so the level is half the key.
  it('looks a place up at its own level', async () => {
    answer = found('/nl/amsterdam')

    expect(await open('/classes#!/areas/2')).toBe('/classes?atlas=/nl/amsterdam')
    expect(lookups).toEqual(['regions city 2'])
  })

  // By its code, not the slug that code suggests: a manager may edit the slug.
  it('looks a country up by its code', async () => {
    answer = found('/united-kingdom')

    expect(await open('/classes#!/countries/GB')).toBe('/classes?atlas=/united-kingdom')
    expect(lookups).toEqual(['regions country GB'])
  })

  it('opens the bare page when the class is gone, or the lookup fails', async () => {
    answer = async () => Response.json(paginated([]))
    expect(await open('/classes#!/events/9')).toBe('/classes')

    vi.spyOn(console, 'error').mockImplementation(() => {})
    answer = async () => Response.json(sahajCloud.serverError, { status: 500 })
    expect(await open('/classes#!/events/1394')).toBe('/classes')
  })

  // The write is refused in a sandboxed document and throttled in Safari.
  it('never boots at the old number, even where the URL write is refused', async () => {
    const write = window.history.replaceState.bind(window.history)

    vi.spyOn(window.history, 'replaceState').mockImplementation((state, title, url) => {
      if (String(url).includes('#!/br')) throw new DOMException('refused', 'SecurityError')
      write(state, title, url)
    })

    expect(await open('/classes#!/events/1394')).toBe(`/classes?atlas=${CLASS_PATH}`)
  })

  it('keeps the route the page already names', async () => {
    expect(await open('/classes?atlas=/nl#!/events/1394')).toBe('/classes?atlas=/nl')
  })

  it('looks nothing up for a fragment it can already read', async () => {
    expect(await open('/classes#!/gb/london')).toBe('/classes?atlas=/gb/london')
    expect(await open('/classes#respond')).toBe('/classes#respond')
    expect(lookups).toEqual([])
  })
})

describe('legacyRecord', () => {
  it.each([
    ['#!/events/1394', { collection: 'events', legacyId: 1394 }],
    ['#/!/events/1394', { collection: 'events', legacyId: 1394 }],
    ['#!/events/1394/', { collection: 'events', legacyId: 1394 }],
    ['#!/events/1394?utm_source=email', { collection: 'events', legacyId: 1394 }],
    ['#!/countries/GB', { collection: 'regions', level: 'country', isoCode: 'GB' }],
    ['#/!/countries/be', { collection: 'regions', level: 'country', isoCode: 'BE' }],
    ['#!/countries/7', { collection: 'regions', level: 'country', legacyId: 7 }],
    ['#!/regions/42', { collection: 'regions', level: 'region', legacyId: 42 }],
    ['#!/areas/2', { collection: 'regions', level: 'city', legacyId: 2 }],
    ['#!/venues/38', { collection: 'regions', level: 'venue', legacyId: 38 }],
  ])('reads %j', (hash, record) => {
    expect(legacyRecord(hash)).toEqual(record)
  })

  // A number under a place's own slugs is one of today's ids, and the old search already spelled
  // its parameters the way today's does.
  it.each([
    '#!/gb/london/1204',
    '#!/gb/london',
    '#!/search?q=Paris&center=2.35,48.85',
    '#!/constructor/12',
    '#!/events/areas',
    '#/events/1394',
    '#!//evil.example',
    '#!/',
    '#respond',
    '',
  ])('leaves %j alone', (hash) => {
    expect(legacyRecord(hash)).toBeUndefined()
  })
})
