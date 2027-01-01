// @vitest-environment jsdom
import type { GeocodingFeature } from '@mapbox/search-js-core'

import { type ReactNode, act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SearchField, SearchLead } from './shared'

import { DEFAULT_WIDGET_MODE, WidgetModeContext } from '@/config/mode'
import { InlineLeadProvider } from '@/hooks/use-inline-aside'
import { LocatorProvider } from '@/hooks/use-locator'

// The place search's "Find my location", offered under the empty field while it has focus: focus,
// and a re-render after the browser's answer, which SSR markup cannot express. Map-less, so the
// locator asks `navigator.geolocation` and the place goes unnamed, with no Mapbox call to answer.
// The geocoder is stubbed as in `shared.search-pick.test`, with an input to focus.
const seen = vi.hoisted(() => ({
  picks: [] as ((value: GeocodingFeature) => void)[],
  routes: [] as string[],
}))

vi.mock('@mapbox/search-js-react', () => ({
  Geocoder: ({ onRetrieve }: { onRetrieve: (value: GeocodingFeature) => void }) => {
    seen.picks.push(onRetrieve)

    return <input aria-label="place" />
  },
}))
// The real `useLocale` reads the language off this i18n, so the spec names no locale module.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', on: () => {}, off: () => {}, store: { on: () => {} } },
  }),
}))
vi.mock('@/config/i18n', () => ({ default: { language: 'en' } }))
vi.mock('@/hooks/use-mapbox', () => ({ useMapbox: () => ({ mapbox: undefined }) }))
vi.mock('@/hooks/use-atlas-navigate', () => ({
  useAtlasNavigate: () => (route: string) => seen.routes.push(route),
}))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: undefined }),
  useQueryClient: () => ({ getQueryData: () => [] }),
}))
vi.mock('@/config/api', () => ({
  default: {},
  clientQuery: () => ({ queryKey: ['client'] }),
  eventQuery: () => ({ queryKey: ['event'] }),
  regionQuery: () => ({ queryKey: ['region'] }),
  regionsQuery: () => ({ queryKey: ['regions'] }),
  geojsonQuery: () => ({ queryKey: ['geojson'] }),
  searchedRegionRoute: () => undefined,
}))

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

const FAILED = 'countries.location_failed'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

/** The browser's answer to the next position request: a fix, or a refusal. */
function answer(position?: { latitude: number; longitude: number }) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (resolve: (position: GeolocationPosition) => void, reject: () => void) =>
        position ? resolve({ coords: position } as GeolocationPosition) : reject(),
    },
  })
}

/** The field under a view's `SearchLead`, its bands in `host`: the inline embed's two layouts. */
const underLead = (host: HTMLElement | null) => (
  <InlineLeadProvider value={host}>
    <SearchLead>
      <SearchField />
    </SearchLead>
  </InlineLeadProvider>
)

async function mount(route = '/', field: ReactNode = <SearchField />) {
  await act(async () => {
    root.render(
      <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, hasMap: false }}>
        <LocatorProvider>
          <MemoryRouter initialEntries={[route]}>{field}</MemoryRouter>
        </LocatorProvider>
      </WidgetModeContext.Provider>,
    )
  })
}

/** The offer under the field, once the field has focus; `null` where none shows. */
async function offer() {
  const input = container.querySelector<HTMLInputElement>('[role="search"] input')

  if (!input) throw new Error('no field in the search landmark')
  await act(async () => input.focus())

  return [...container.querySelectorAll<HTMLButtonElement>('[role="search"] button')].find(
    (button) => button.textContent === 'countries.find_my_location',
  )
}

async function press() {
  const button = await offer()

  if (!button) throw new Error('no "Find my location" under the focused, empty field')
  await act(async () => button.click())
}

beforeEach(() => {
  seen.picks.length = 0
  seen.routes.length = 0
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  Reflect.deleteProperty(navigator, 'geolocation')
})

describe('SearchField — "Find my location" under the empty field', () => {
  it('opens classes near the position the browser gives', async () => {
    answer({ latitude: 52.2053, longitude: 0.1218 })
    await mount()
    await press()

    expect(seen.routes).toHaveLength(1)
    expect(seen.routes[0]).toMatch(/^\/search\?/)
    // Rounded to a neighbourhood before it reaches the URL (`coarsePoint`).
    expect(seen.routes[0]).toContain('center=0.122%2C52.205')
    expect(container.textContent).not.toContain(FAILED)
  })

  it('says so under the field when the browser refuses, and a picked place closes the note', async () => {
    answer()
    await mount()
    await press()

    expect(seen.routes).toEqual([])
    expect(container.textContent).toContain(FAILED)
    // The note answers instead of offering the same request again.
    expect(await offer()).toBeUndefined()

    await act(async () =>
      seen.picks.at(-1)!({
        properties: {
          full_address: 'Cambridge',
          coordinates: { longitude: 0.12, latitude: 52.2 },
          context: {},
        },
      } as unknown as GeocodingFeature),
    )

    expect(container.textContent).not.toContain(FAILED)
  })

  // Watched failing with the state held by the field itself, which the crossing remounts: the
  // position arrived and opened nothing.
  it('still answers a request that was out when the inline embed crossed its layouts', async () => {
    let fix!: (position: GeolocationPosition) => void

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (resolve: typeof fix) => (fix = resolve) },
    })
    await mount('/', underLead(null))
    await press()

    const ahead = document.body.appendChild(document.createElement('div'))

    await mount('/', underLead(ahead))
    expect(ahead.querySelector('[role="search"]')).not.toBeNull()
    await act(async () =>
      fix({ coords: { latitude: 52.2053, longitude: 0.1218 } } as GeolocationPosition),
    )
    ahead.remove()

    expect(seen.routes).toHaveLength(1)
    expect(seen.routes[0]).toContain('center=0.122%2C52.205')
  })

  it('is not offered once the field holds a place', async () => {
    await mount('/search?q=Cambridge&center=0.12,52.2')

    expect(await offer()).toBeUndefined()
  })

  it('goes away on Escape, since it covers what sits under the field', async () => {
    await mount()

    expect(await offer()).toBeDefined()

    const input = container.querySelector('[role="search"] input')!

    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    expect(
      [...container.querySelectorAll('[role="search"] button')].some(
        (button) => button.textContent === 'countries.find_my_location',
      ),
    ).toBe(false)
  })
})
