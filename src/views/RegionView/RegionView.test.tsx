import type { ReactNode } from 'react'
import type { Region } from '@/types'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RegionView } from './RegionView'

import livePreview, { LIVE_PREVIEW_INACTIVE } from '@/config/live-preview/protocol'
import { mockParentRegion } from '@/mocks/regions'

// Emptied, so the page also renders its empty state, which must not draw a second field.
const region: Region = { ...mockParentRegion, subregions: [], events: [], onlineEvents: [] }
let shown: typeof region = region
let framed: typeof region | undefined
let calendarTo: string | undefined
const frameRegion = vi.fn()

// Chrome is stubbed with markers, not nulls, so order can be read off the markup.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useSuspenseQuery: () => ({ data: shown }),
}))
vi.mock('@/config/api', () => ({ regionQuery: () => ({ queryKey: ['region'] }) }))
// The add-a-class row reads the region tree; its own spec owns what it says.
vi.mock('@/hooks/use-add-class-link', () => ({
  useAddClassLink: () => ({ href: '/add', label: 'add', description: 'hint' }),
}))
vi.mock('@/hooks/use-served-locale', () => ({ useServedLocale: () => 'en' }))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({
    locale: 'en',
    formatLocale: 'en-US',
    countryName: (code: string) => code,
  }),
}))
vi.mock('@/hooks/use-prefetch-event', () => ({ usePrefetchEvents: () => {} }))
vi.mock('@/hooks/use-map-controller', () => ({
  useMapController: () => ({ hasMap: true, frameRegion }),
}))
vi.mock('@/components/atoms/Drawer', () => ({
  DrawerBody: ({ children }: { children: ReactNode }) => <section>body:{children}</section>,
  DrawerToolbar: ({ children, field }: { children: ReactNode; field?: boolean }) => (
    <aside>
      {field ? 'field-toolbar' : 'toolbar'}:{children}
    </aside>
  ),
}))
vi.mock('@/components/molecules', () => ({
  ActiveFilterChips: () => null,
  List: ({ children }: { children: ReactNode }) => <ul>{children}</ul>,
  ListItem: ({ label, description }: { label: string; description?: string }) => (
    <li>
      {label}
      {description && <small>{description}</small>}
    </li>
  ),
}))
vi.mock('@/components/organisms', () => ({
  FallbackAlert: ({ children }: { children?: ReactNode }) => (
    <i>{children ? 'panel-with-search-field' : 'panel'}</i>
  ),
}))
vi.mock('@/views/MatchingClasses', () => ({ MatchingClasses: () => <i>matching-classes</i> }))
vi.mock('@/views/nav', () => ({
  NavHeader: ({ title, actions }: { title: ReactNode; actions: ReactNode }) => (
    <header>
      <h2>{title}</h2>
      {actions}
    </header>
  ),
}))
vi.mock('@/views/shared', () => ({
  CalendarButton: ({ to }: { to: string }) => {
    calendarTo = to

    return <i>calendar-button</i>
  },
  FilterButton: () => <i>filter-button</i>,
  LocationLine: ({ near }: { near: { level: string } }) => <i>location-line near:{near.level}</i>,
  SearchField: () => <i>search-field</i>,
  // Framing is a render-body call here, so the callback runs under `renderToStaticMarkup` and
  // the spy below reads what the view asked the camera for.
  useFrameOnTop: (frame: (opts: { isEntry: boolean }) => void) => frame({ isEntry: true }),
  useFrameableRegion: () => framed,
}))

describe('RegionView — search on a place page', () => {
  it('puts one search field in a toolbar under a header of calendar and filters', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <RegionView slug={region.slug} />
      </MemoryRouter>,
    )

    expect(markup).toMatch(
      /<header><h2>[^<]*<\/h2><i>calendar-button<\/i><i>filter-button<\/i><\/header><aside>field-toolbar:<i>search-field<\/i><\/aside><i>location-line[^<]*<\/i><section>body:.*<i>panel<\/i>/,
    )
    expect(markup).not.toContain('panel-with-search-field')
  })
})

describe('RegionView — its calendar', () => {
  const calendarAt = (entry: string) => {
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[entry]}>
        <RegionView slug={region.slug} />
      </MemoryRouter>,
    )

    return calendarTo
  }

  it('opens on the place, and on the answers that narrow it', () => {
    expect(calendarAt(`/${region.slug}`)).toBe(`/calendar?region=${region.slug}`)
    expect(calendarAt(`/${region.slug}?time=evening`)).toBe(
      `/calendar?time=evening&region=${region.slug}`,
    )
  })
})

describe('RegionView — the location line under the search', () => {
  // Where the line shows is `locationLineHere`'s, spec'd beside it; the page hands its region over.
  it('hands its region to the line after the search', () => {
    shown = { ...region, level: 'country', countryCode: 'GB' } as typeof region

    expect(
      renderToStaticMarkup(
        <MemoryRouter>
          <RegionView slug={region.slug} />
        </MemoryRouter>,
      ),
    ).toContain('location-line near:country')
  })
})

describe('RegionView — framing a region the camera cannot fit', () => {
  const render = () =>
    renderToStaticMarkup(
      <MemoryRouter>
        <RegionView slug={region.slug} />
      </MemoryRouter>,
    )

  it('frames the ancestor the climb found, not the region with no bounds of its own', () => {
    shown = { ...region, bounds: null, center: null }
    framed = { ...region, slug: 'belgium', bounds: [2, 49, 7, 52] } as typeof region
    frameRegion.mockClear()

    render()

    expect(frameRegion).toHaveBeenCalledWith(framed)
  })

  it('frames the region itself when nothing above it can be fitted either', () => {
    shown = { ...region, bounds: null, center: null }
    framed = undefined
    frameRegion.mockClear()

    render()

    // Not a skipped call: `frameRegion` is also what drops the boundary and the pin the previous
    // view left on the map, and a region with no bounds reaches exactly that branch.
    expect(frameRegion).toHaveBeenCalledWith(shown)
  })
})

describe('RegionView — a place row', () => {
  it('carries its subtitle under its name, and a row without one carries nothing', () => {
    shown = {
      ...region,
      subregions: [
        { id: 1506, slug: 'peel-region', level: 'city', name: 'Peel Region', subtitle: 'Mississauga, Brampton', eventCount: 3, path: '/ca/ontario/peel-region' }, // prettier-ignore
        { id: 1507, slug: 'toronto', level: 'city', name: 'Toronto', subtitle: null, eventCount: 3, path: '/ca/ontario/toronto' }, // prettier-ignore
      ],
    }

    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <RegionView slug={region.slug} />
      </MemoryRouter>,
    )

    expect(markup).toContain('<li>Peel Region<small>Mississauga, Brampton</small></li>')
    expect(markup).toContain('<li>Toronto</li>')
  })
})

describe('RegionView — a place with one class', () => {
  const render = () => {
    shown = { ...region, singleEventPath: `${region.path}/507` }

    return renderToStaticMarkup(
      <MemoryRouter initialEntries={[region.path]}>
        <RegionView slug={region.slug} />
      </MemoryRouter>,
    )
  }

  afterEach(() => {
    Object.assign(livePreview, LIVE_PREVIEW_INACTIVE)
  })

  it('leaves for the class, so it draws nothing of its own', () => {
    expect(render()).toBe('')
  })

  it('stays on its own page while a document is previewed', () => {
    livePreview.active = true

    expect(render()).toContain('<header>')
  })

  it('still leaves in a translations session, which locks no route', () => {
    livePreview.active = true
    livePreview.scope = 'sy-atlas-translations'

    expect(render()).toBe('')
  })
})
