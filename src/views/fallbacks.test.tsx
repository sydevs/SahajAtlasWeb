import type { ReactNode } from 'react'
import type { NavHeaderProps } from '@/views/nav'
import type { RegionNode } from '@/types'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { DrawerErrorFallback, DrawerLoading } from './fallbacks'

import { calendarControls } from '@/views/CalendarView/calendar-chrome'
import { atlasError } from '@/lib/report'

// The chrome a view keeps while it loads or after it threw mirrors the loaded view's header,
// so nothing moves when the view arrives, and the body never draws a second search field under
// one the chrome already shows. Chrome is stubbed with markers so both read off the markup.
vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}))
// The tree the chrome reads cache-only. Brighton is a city with a subtitle of its own; East
// Sussex is a region carrying one, which no place page shows. Every other slug misses the tree,
// which is what a cold deep link has.
const { regions } = vi.hoisted(() => ({
  regions: [
    { id: 1, slug: 'brighton', name: 'Brighton', subtitle: 'East Sussex', level: 'city' },
    {
      id: 2,
      slug: 'east-sussex',
      name: 'East Sussex',
      subtitle: 'The South East',
      level: 'region',
    },
  ] satisfies RegionNode[],
}))

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => ({
    data: queryKey[0] === 'regions' ? regions : undefined,
  }),
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-US', countryName: () => undefined }),
}))
vi.mock('@/components/atoms/Drawer', () => ({
  DrawerBody: ({ children }: { children: ReactNode }) => <section>body:{children}</section>,
  DrawerHeader: ({ children }: { children: ReactNode }) => <header>{children}</header>,
  DrawerToolbar: ({ children, field }: { children: ReactNode; field?: boolean }) => (
    <aside>
      {field ? 'field-toolbar' : 'toolbar'}:{children}
    </aside>
  ),
  useDrawerMode: () => 'anchored',
}))
vi.mock('@/components/molecules', () => ({
  CENTERED_BODY: '',
  FallbackPanel: ({ hasSearchChrome }: { hasSearchChrome?: boolean }) => (
    <i>{hasSearchChrome ? 'panel' : 'panel-with-search-field'}</i>
  ),
  ListToolbar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SortMenu: () => <i>sort-menu</i>,
}))
vi.mock('@/views/nav', () => ({
  BackButton: () => <i>back</i>,
  // The title and the subtitle are what the chrome derives, so they are markers of their own.
  NavHeader: ({ actions, subtitle, title }: NavHeaderProps) => (
    <header>
      {title && <h2>{title}</h2>}
      {actions}
      {subtitle && <p>{subtitle}</p>}
    </header>
  ),
  NavRow: () => <i>nav-row</i>,
}))
vi.mock('@/views/shared', () => ({
  CalendarButton: () => <i>calendar-button</i>,
  DrawerTitle: () => <h2>title</h2>,
  ExpandSheetButton: () => null,
  FilterButton: () => <i>filter-button</i>,
  SearchField: () => <i>search-field</i>,
  useDrawerControl: () => ({ collapsed: false }),
  useRootHeader: () => true,
}))

const at = (path: string, view: ReactNode) =>
  renderToStaticMarkup(<MemoryRouter initialEntries={[path]}>{view}</MemoryRouter>)

const error = (kind: 'server' | 'not-found') => (
  <DrawerErrorFallback error={atlasError(kind, 'x')} resetErrorBoundary={() => {}} />
)

describe("a place page's loading and error chrome", () => {
  it('loads with the page header and the field band, the field drawn inert', () => {
    const markup = at('/gb/south-east', <DrawerLoading />)

    // The field's shape (`SkeletonField`), hidden from assistive tech, never a live field.
    expect(markup).toMatch(
      /^<header><i>calendar-button<\/i><i>filter-button<\/i><\/header><aside>field-toolbar:<div aria-hidden="true"/,
    )
    expect(markup).not.toContain('search-field')
    expect(markup).not.toMatch(/<input[\s>]/)
  })

  it('fails with the same header, a live field, and no second field in the body', () => {
    const markup = at('/gb/south-east', error('server'))

    expect(markup).toMatch(
      /<header><i>calendar-button<\/i><i>filter-button<\/i><\/header><aside>field-toolbar:<i>search-field<\/i><\/aside><section>body:<i>panel<\/i>/,
    )
  })

  it('keeps the field band on a dead place link, with nothing to scope controls to', () => {
    const markup = at('/gb/nowhere', error('not-found'))

    expect(markup).toMatch(
      /<header><\/header><aside>field-toolbar:<i>search-field<\/i><\/aside><section>body:<i>panel<\/i>/,
    )
  })

  it('gives the online classes page no search control, as its view has none', () => {
    const markup = at('/gb/east-sussex/online', <DrawerLoading />)

    // OnlineView's own header: the roll-up's title over the region it rolls up.
    expect(markup).toMatch(
      /^<header><h2>online\.title<\/h2><p>East Sussex<\/p><\/header><section>body:/,
    )
  })

  it('offers the free line under the roll-up before the region tree names the place', () => {
    // OnlineView's own fallback, so the roll-up's header is the same height either way.
    expect(at('/gb/nowhere/online', <DrawerLoading />)).toMatch(
      /^<header><h2>online\.title<\/h2><p>common\.chrome\.all_classes_free<\/p><\/header>/,
    )
  })

  it('names a loading city by its own subtitle, so the band below it does not move', () => {
    const markup = at('/gb/east-sussex/brighton', <DrawerLoading />)

    expect(markup).toMatch(
      /^<header><h2>Brighton<\/h2><i>calendar-button<\/i><i>filter-button<\/i><p>East Sussex<\/p><\/header>/,
    )
  })

  it('withholds a subtitle the place page itself would not show', () => {
    // Only a city page shows the node's own subtitle. A region page shows "All classes are free",
    // or nothing, and the tree cannot say which.
    expect(at('/gb/east-sussex', <DrawerLoading />)).not.toContain('The South East')
  })

  it("puts the root's field under its title, as CountriesView has it, and the body without one", () => {
    expect(at('/', error('server'))).toMatch(
      /^<header><h2>title<\/h2><div[^>]*><i>filter-button<\/i><\/div><\/header><aside>field-toolbar:<i>search-field<\/i><\/aside><section>body:<i>panel<\/i>/,
    )
  })
})

describe("the calendar's loading chrome", () => {
  // The calendar's view is its route, so the chrome draws it from the entry it already holds.
  // Drawing the Month's controls and grid for the Week steps everything below them by 40px and
  // again by 36px (#576).
  it.each([
    ['/calendar/week', true],
    ['/calendar', false],
  ])('draws %s with that view’s controls', (path, week) => {
    expect(at(path, <DrawerLoading />)).toContain(calendarControls({ week }))
  })

  it('lists the Week’s days where the Month draws its grid of them', () => {
    expect(at('/calendar/week', <DrawerLoading />)).not.toContain('grid-cols-7')
    expect(at('/calendar', <DrawerLoading />)).toContain('grid-cols-7')
  })
})
