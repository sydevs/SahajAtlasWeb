// @vitest-environment jsdom
//
// A link to the retired atlas, from the host page's URL to the one the widget leaves there. The
// lookup happens above the router, so nothing below `AtlasBoot` can see it go wrong: read as a
// route, the old number opens another class, and every other gate stays green.
import type { LoaderConfig } from '@/loader/config'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Widget from '@/Widget'
import atlasAuth from '@/config/api/auth'
import embed, { DEFAULT_EMBED_CONFIG } from '@/config/embed'
import { queryClient } from '@/config/query-client'

vi.mock('@/App', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/App')>()),
  default: () => <p>the app</p>,
}))

const CLASS_PATH = '/br/minas-gerais/brumadinho/1788'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

let container: HTMLDivElement
/** Every record lookup the widget sent, as its collection and `where`. */
let lookups: string[]
/** Answers a lookup. */
let answer: () => Promise<Response>

const found = (webPath: string) => async () =>
  Response.json({ docs: [{ id: 1788, webPath }], totalPages: 1 })

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  lookups = []
  answer = found(CLASS_PATH)

  vi.stubGlobal(
    'fetch',
    vi.fn((input: URL | string) => {
      const url = new URL(input.toString())

      if (!url.searchParams.has('where[legacyId][equals]')) {
        return Promise.reject(new Error('no network in this lane'))
      }

      const level = url.searchParams.get('where[level][equals]')
      const id = url.searchParams.get('where[legacyId][equals]')

      lookups.push([url.pathname.split('/').at(-1), level, id].filter(Boolean).join(' '))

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

  it('opens the bare page when the class is gone, or the lookup fails', async () => {
    answer = async () => Response.json({ docs: [], totalPages: 1 })
    expect(await open('/classes#!/events/9')).toBe('/classes')

    vi.spyOn(console, 'error').mockImplementation(() => {})
    answer = async () => Response.json({ errors: [] }, { status: 500 })
    expect(await open('/classes#!/events/1394')).toBe('/classes')
  })

  it('looks nothing up for a link it can already read, or beside a current route', async () => {
    expect(await open('/classes#!/countries/GB')).toBe('/classes?atlas=/gb')
    expect(await open('/classes#!/gb/london')).toBe('/classes?atlas=/gb/london')
    expect(await open('/classes?atlas=/nl#!/events/1394')).toBe('/classes?atlas=/nl')
    expect(await open('/classes#respond')).toBe('/classes#respond')
    expect(lookups).toEqual([])
  })
})
