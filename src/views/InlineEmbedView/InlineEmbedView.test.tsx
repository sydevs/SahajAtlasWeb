// @vitest-environment jsdom
//
// A DOM because both halves read one: the heading defers to an `h1` already on the host's page,
// found by `hostHeading` from its box, and "Expand map" either expands in place or opens a tab.
// The host's `h1` is real and only its box is stubbed, since jsdom lays nothing out.
//
// Deliberately no @testing-library/react. React exports `act`, and `createRoot` is enough.
import type { ReactNode } from 'react'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ExpandButton, PlaceHeading } from './InlineEmbedView'

import embed from '@/config/embed'
import { DEFAULT_WIDGET_MODE, type WidgetMode, WidgetModeContext } from '@/config/mode'
import { LocalExpansionProvider, useExpansion } from '@/hooks/use-expansion'
import { LandingViewContext } from '@/hooks/use-landing-view'
import { mockRegionNodes } from '@/mocks/regions'
import { regionsQuery } from '@/config/api'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const LONDON = '/gb/greater-london/london'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let hostTitle: HTMLHeadingElement | null

const render = (node: ReactNode, path: string, mode: Partial<WidgetMode> = {}) => {
  const client = new QueryClient()

  client.setQueryData(regionsQuery('en').queryKey, mockRegionNodes)
  client.setQueryData(['event', 42, 'en'], { title: 'Friday Morning Meditation' })

  return act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <WidgetModeContext.Provider value={{ ...DEFAULT_WIDGET_MODE, ...mode }}>
          <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
        </WidgetModeContext.Provider>
      </QueryClientProvider>,
    ),
  )
}

/** The host page's own title, outside the widget, drawn at `width`×`height`. */
const hostH1 = (width: number, height: number) => {
  hostTitle = document.createElement('h1')
  hostTitle.textContent = 'Meditation in London'
  hostTitle.getBoundingClientRect = () => ({ width, height }) as DOMRect
  document.body.prepend(hostTitle)
}

const heading = () => container.querySelector('h1, h2')

beforeEach(() => {
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  hostTitle = null
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  hostTitle?.remove()
  embed.observed = null
  vi.unstubAllGlobals()
})

/** The heading, on a widget the host opened on `landing`. */
const headingLandedOn = (landing: string) => (
  <LandingViewContext.Provider value={landing}>
    <PlaceHeading />
  </LandingViewContext.Provider>
)

describe('the page heading', () => {
  it("is the page's h1 where the host has none", async () => {
    await render(<PlaceHeading />, LONDON)

    expect(heading()?.tagName).toBe('H1')
    expect(heading()?.textContent).toBe('Free meditation classes in London')
  })

  it('names the world where the route is in no place', async () => {
    await render(<PlaceHeading />, '/')

    expect(heading()?.textContent).toBe('Free meditation classes')
  })

  it("gives way to the host's own visible h1 on the view the widget opened on", async () => {
    hostH1(400, 40)
    await render(headingLandedOn(LONDON), LONDON)

    expect(heading()).toBeNull()
  })

  it('comes back as an h2 once the visitor moves on from that view', async () => {
    hostH1(400, 40)
    await render(headingLandedOn('/gb'), LONDON)

    expect(heading()?.tagName).toBe('H2')
    expect(heading()?.textContent).toBe('Free meditation classes in London')
  })

  it('still shows, as an h2, beside a host h1 drawn visually hidden', async () => {
    hostH1(1, 1)
    await render(headingLandedOn(LONDON), LONDON)

    expect(heading()?.tagName).toBe('H2')
  })

  it("names a class in its town, which the host's own title does not", async () => {
    hostH1(400, 40)
    await render(headingLandedOn(`${LONDON}/42`), `${LONDON}/42`)

    expect(heading()?.textContent).toBe('Friday Morning Meditation in London')
  })

  it("names the calendar's place from its filters, beside the host's own h1", async () => {
    hostH1(400, 40)
    await render(headingLandedOn('/calendar'), '/calendar?region=london')

    expect(heading()?.textContent).toBe('Upcoming free meditation classes in London')
  })

  // A place page's filters narrow the page itself, so it is still headed by the place.
  it('names a filtered place page as the place', async () => {
    await render(<PlaceHeading />, '/gb/london?time=evening')

    expect(heading()?.textContent).toBe('Free meditation classes in London')
  })

  it('names the world list narrowed to online as the online classes', async () => {
    await render(<PlaceHeading />, '/?format=online')

    expect(heading()?.textContent).toBe('Online meditation classes')
  })

  it('names a calendar scoped to no place as the calendar', async () => {
    await render(<PlaceHeading />, '/calendar')

    expect(heading()?.textContent).toBe('Upcoming free meditation classes')
  })
})

describe('Expand map', () => {
  let expanded = false

  function ExpansionProbe() {
    expanded = useExpansion().expanded

    return null
  }

  const withExpansion = (
    <LocalExpansionProvider>
      <ExpandButton />
      <ExpansionProbe />
    </LocalExpansionProvider>
  )

  const control = () => container.querySelector<HTMLElement>('a, button')

  it('opens the map over the page, from an embed with a map at the top level', async () => {
    await render(withExpansion, LONDON)

    expect(control()?.tagName).toBe('BUTTON')
    expect(control()?.textContent).toBe('Expand map')

    await act(async () => control()?.click())

    expect(expanded).toBe(true)
  })

  it.each([
    ['the standalone page', { standalone: true }, null],
    ['a map-less embed', { hasMap: false }, null],
    ['an embed in a framed host page', {}, false],
  ] as const)('opens a page that fits in a new tab, from %s', async (_, mode, topLevel) => {
    if (topLevel === false) embed.observed = { topLevel } as unknown as typeof embed.observed
    await render(withExpansion, LONDON, mode)

    expect(control()?.tagName).toBe('A')
    expect(control()?.getAttribute('target')).toBe('_blank')
    expect(control()?.getAttribute('href')).toMatch(/^https:\/\//)
  })
})
