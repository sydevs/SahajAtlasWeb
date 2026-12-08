// @vitest-environment jsdom
//
// A DOM because what is under test is state a surface keeps across its own URL writes: the place
// let go stays offered, unpressed, until the visitor leaves the results. SSR renders one frame and
// cannot press anything. The real filter editor writes through a real router.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import {
  type Location,
  MemoryRouter,
  type NavigateFunction,
  useLocation,
  useNavigate,
} from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FilterMenus, FilterSidePanel } from './FilterMenus'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'en', on() {}, off() {} },
  }),
}))
vi.mock('@/hooks/use-place-name', () => ({
  usePlaceName: (slug: string | null) => (slug ? `place:${slug}` : undefined),
}))
// London holds 7 classes and the wider results 99, so a count names what it was taken over.
vi.mock('@/hooks/use-filter-counts', async () => {
  const { scopeFacets } = await vi.importActual<typeof import('@/lib/shape')>('@/lib/shape')
  const facets = scopeFacets([])

  return {
    useFilterCounts: (filters: { region: string | null } | null) =>
      filters && {
        ...facets,
        counts: { ...facets.counts, total: filters.region === 'london' ? 7 : 99 },
      },
    useFilterScope: () => undefined,
  }
})

let seen: Location
let navigate: NavigateFunction

function RouterProbe() {
  seen = useLocation()
  navigate = useNavigate()

  return null
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = (entry: string, surface = <FilterMenus />) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        {surface}
        <RouterProbe />
      </MemoryRouter>,
    ),
  )

const toggle = () =>
  [...host.querySelectorAll('button')].find((button) => button.textContent?.includes('place:'))
const press = () => act(async () => toggle()?.click())
const region = () => new URLSearchParams(seen.search).get('region')
const clear = () => host.querySelector<HTMLButtonElement>('[aria-label="filters.chrome.clear"]')

describe('FilterMenus — the place toggle let go', () => {
  it('stays, unpressed, and presses the place back', async () => {
    await mount('/search?region=london')
    expect(toggle()?.getAttribute('aria-pressed')).toBe('true')

    await press()
    expect(region()).toBeNull()
    expect(toggle()?.textContent).toContain('place:london')
    expect(toggle()?.getAttribute('aria-pressed')).toBe('false')

    await press()
    expect(region()).toBe('london')
    expect(toggle()?.getAttribute('aria-pressed')).toBe('true')
  })

  it.each([
    ['another place is searched', '/search?q=Paris&center=2.35,48.85'],
    ['the visitor leaves the results', '/gb'],
  ])('is forgotten once %s', async (_, next) => {
    await mount('/search?region=london')
    await press()
    expect(toggle()).toBeDefined()

    await act(async () => navigate(next))
    expect(toggle()).toBeUndefined()
  })
})

describe('FilterMenus — Clear over a place', () => {
  it('takes the place, which stays offered to press back', async () => {
    await mount('/search?region=london')
    await act(async () => clear()?.click())

    expect(region()).toBeNull()
    expect(toggle()?.getAttribute('aria-pressed')).toBe('false')
    expect(clear()).toBeNull()
  })
})

describe('FilterSidePanel — the place let go', () => {
  const choice = () => toggle()?.getAttribute('data-state')

  it('stays, unpressed, and presses the place back', async () => {
    await mount('/search?region=london', <FilterSidePanel />)
    expect(choice()).toBe('on')
    expect(toggle()?.textContent).toContain('7')

    await press()
    expect(region()).toBeNull()
    expect(choice()).toBe('off')
    // Counted as if pressed, not with the wider results the form now counts.
    expect(toggle()?.textContent).toContain('7')
    expect(toggle()?.textContent).not.toContain('99')

    await press()
    expect(region()).toBe('london')
    expect(choice()).toBe('on')
  })

  it('is forgotten once another place is searched', async () => {
    await mount('/search?region=london', <FilterSidePanel />)
    await press()

    await act(async () => navigate('/search?q=Paris&center=2.35,48.85'))
    expect(toggle()).toBeUndefined()
  })
})
