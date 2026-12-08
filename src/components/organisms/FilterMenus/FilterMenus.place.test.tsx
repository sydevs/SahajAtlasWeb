// @vitest-environment jsdom
//
// A DOM because what is under test is state the row keeps across its own URL writes: the place
// toggle let go stays offered, unpressed, until the visitor leaves the results. SSR renders one
// frame and cannot press anything. The real filter editor writes through a real router.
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

import { FilterMenus } from './FilterMenus'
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
vi.mock('@/hooks/use-filter-counts', () => ({
  useFilterCounts: () => undefined,
  useFilterScope: () => undefined,
}))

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

const mount = (entry: string) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <FilterMenus />
        <RouterProbe />
      </MemoryRouter>,
    ),
  )

const toggle = () =>
  [...host.querySelectorAll('button')].find((button) => button.textContent?.includes('place:'))
const press = () => act(async () => toggle()?.click())
const region = () => new URLSearchParams(seen.search).get('region')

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
