import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { SkeletonBody, skeletonShape } from './Skeleton'

import { BootFallback } from '@/views/BootFallback'
import { calendarControls } from '@/views/CalendarView/calendar-chrome'
import { resolveStack } from '@/lib/shape/path'

// Node-only SSR assertions (see `docs/testing.md`). Every key renders as itself.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
const shapeAt = (path: string) => skeletonShape(resolveStack(path).at(-1))

describe('skeletonShape', () => {
  it.each([
    ['/', { header: 'home', body: 'places' }],
    ['/search', { header: 'search', body: 'classes' }],
    ['/gb', { header: 'titled-field', body: 'places' }],
    ['/gb/south-east', { header: 'titled-field', body: 'places' }],
    ['/gb/south-east/london', { header: 'titled-field', body: 'classes' }],
    ['/gb/online', { header: 'titled', body: 'classes' }],
    ['/gb/south-east/london/1817', { header: 'class', body: 'class' }],
    ['/calendar', { header: 'calendar', body: 'month' }],
    ['/filters', { header: 'closable', body: 'filters' }],
    ['/gb/south-east/london/1817/register', { header: 'titled-subtitle', body: 'form' }],
    // A retired share link opens its class.
    ['/gb/south-east/london/1817/share', { header: 'class', body: 'class' }],
  ])('%s loads as %o', (path, shape) => {
    expect(shapeAt(path)).toEqual(shape)
  })

  // The view rides in a parameter, not the path, so the route alone cannot say which body is on
  // its way: the Week lists classes where the Month draws a grid.
  it('loads the calendar’s Week as a list and its Month as a grid', () => {
    const calendar = resolveStack('/calendar').at(-1)

    expect(skeletonShape(calendar, { view: 'week' }).body).toBe('week')
    expect(skeletonShape(calendar).body).toBe('month')
  })

  it('trusts the region tree over the route once it has the level', () => {
    const prague = resolveStack('/cz/prague').at(-1)

    expect(skeletonShape(prague).body).toBe('places')
    expect(skeletonShape(prague, { level: 'city' }).body).toBe('classes')
  })
})

describe('SkeletonBody', () => {
  it.each(['places', 'classes', 'class', 'form', 'filters', 'month', 'week'] as const)(
    'says it is loading once, hides its shapes, and holds the sheet (%s)',
    (body) => {
      const html = renderToStaticMarkup(<SkeletonBody body={body} />)

      expect(html.split('role="status"').length - 1).toBe(1)
      expect(html).toContain('aria-hidden="true"')
      expect(html).toContain('data-sy-loading')
    },
  )

  it('leaves Register out where it pins to the sheet foot', () => {
    expect(renderToStaticMarkup(<SkeletonBody body="class" />)).toContain('h-12 w-full')
    expect(renderToStaticMarkup(<SkeletonBody body="class" cta={false} />)).not.toContain(
      'h-12 w-full',
    )
  })
})

describe('BootFallback', () => {
  const boot = (path: string) =>
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[path]}>
        <BootFallback />
      </MemoryRouter>,
    )

  it('draws a route with a shape as that shape', () => {
    const city = boot('/gb/south-east/london')

    expect(city).toContain('common.a11y.finding_classes')
    expect(city).toContain('py-4')
  })

  // The two views lay their controls out differently, and the chrome drawing the other one's is
  // a 40px step under everything below it (#576). The browser lane measures the step; this holds
  // which layout each view's address asks for.
  it.each([
    ['/calendar?view=week', true],
    ['/calendar', false],
  ])('draws %s with the controls that view lays out', (path, week) => {
    expect(boot(path)).toContain(calendarControls({ week }))
  })

  it('clips its placeholder body, in place of the body slot’s own scrolling', () => {
    // The drawer's body slot, by the footer spacer only it carries.
    const body = boot('/gb/south-east/london').match(
      /class="([^"]*after:h-\[var\(--sy-footer-h[^"]*)"/,
    )?.[1]

    expect(body).toContain('overflow-y-clip')
    expect(body).not.toContain('overflow-y-auto')
  })
})

describe('the primitives', () => {
  it('hide their shapes from assistive tech, pulsing unless motion is reduced', async () => {
    const { SkeletonGroup, SkeletonLine } = await import('./Skeleton')
    const html = renderToStaticMarkup(
      <SkeletonGroup>
        <SkeletonLine className="text-lg" />
      </SkeletonGroup>,
    )

    expect(html).toMatch(/^<div aria-hidden="true" class="motion-safe:animate-pulse/)
    // A real line box at the text size it stands for.
    expect(html).toContain('text-lg')
    expect(html).toContain('\u200b')
  })
})
