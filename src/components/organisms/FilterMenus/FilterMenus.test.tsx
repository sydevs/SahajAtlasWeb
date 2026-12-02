import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { FilterMenus, FilterSidePanel } from './FilterMenus'

import { DEFAULT_FILTERS, type EventFilters } from '@/lib/shape'

// Node-only SSR assertions (see `docs/testing.md`). Every menu is a closed portal here, so only the
// row and its buttons render, which is what these cases are about. The URL (through the filter
// editor and the search params), copy and the scope are mocked at the boundary; with no scope,
// the Language button has nothing to offer.
// One online and one in-person class: a scope the online-or-in-person question can narrow.
const MIXED = [{ eventType: 'online' }, { eventType: 'offline' }]

const state = vi.hoisted(() => ({
  filters: {} as EventFilters,
  scope: undefined as unknown,
}))

vi.mock('@/hooks/use-filter-editor', () => ({
  useFilterEditor: () => ({ filters: state.filters, write() {}, clear() {} }),
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: 'en',
    formatLocale: 'en-US',
    languageLabel: (code: string) => code,
    countryName: (code: string) => (code === 'GB' ? 'United Kingdom' : undefined),
  }),
}))
vi.mock('@/hooks/use-filter-counts', () => ({
  useFilterCounts: () => undefined,
  useFilterScope: () => state.scope,
}))

const render = (
  value: Partial<EventFilters> = {},
  { scope = MIXED as unknown } = {},
  variant: 'inline' | 'floating' = 'floating',
) => {
  Object.assign(state, { filters: { ...DEFAULT_FILTERS, ...value }, scope })

  return renderToStaticMarkup(<FilterMenus variant={variant} />)
}

const buttons = (html: string) => html.match(/<button[^>]*>.*?<\/button>/g) ?? []
const filled = (button?: string) => Boolean(button?.includes('bg-primary-12'))

describe('FilterMenus — nothing chosen', () => {
  const html = render()

  // Where is the place search's question, so no button asks it.
  it('shows online or in person and When as questions, none filled, and no Clear', () => {
    const shown = buttons(html)

    expect(shown.map((button) => button.replace(/<[^>]+>/g, ''))).toEqual([
      'filters.format.label',
      'filters.when.label',
    ])
    expect(shown.some(filled)).toBe(false)
  })
})

describe('FilterMenus — Tuesday evening, online', () => {
  const [clear, format, when] = buttons(
    render({ daysOfWeek: [2], timeOfDay: ['evening'], format: 'online' }),
  )

  it('puts Clear first in the row', () => {
    expect(clear).toContain('aria-label="filters.chrome.clear"')
  })

  it('fills each answered button and names its answer', () => {
    expect(filled(format)).toBe(true)
    expect(format).toContain('common.format.online')
    expect(filled(when)).toBe(true)
    expect(when).toContain('Tue · filters.time.evening')
  })

  it('says the question before the answer to a screen reader', () => {
    expect(when).toMatch(/<span class="sr-only">filters\.when\.label: <\/span>Tue · /)
  })
})

describe('FilterMenus — online or in person', () => {
  it('leaves the question out where every class here is in person', () => {
    const shown = buttons(render({}, { scope: [{ eventType: 'offline' }] }))

    expect(shown.map((button) => button.replace(/<[^>]+>/g, ''))).toEqual(['filters.when.label'])
  })

  it('keeps it while answered, so the answer can be undone', () => {
    const [, format] = buttons(render({ format: 'online' }, { scope: [] }))

    expect(format).toContain('common.format.online')
  })
})

describe('FilterMenus — past two answers, a count', () => {
  it('counts the When answers rather than listing them', () => {
    const [, , when] = buttons(render({ daysOfWeek: [2, 3], timeOfDay: ['evening'] }))

    expect(when).toContain('filters.when.count')
    expect(when).not.toContain('Tue')
  })

  it('still names two', () => {
    const [, , when] = buttons(render({ daysOfWeek: [2], timeOfDay: ['evening'] }))

    expect(when).toContain('Tue · filters.time.evening')
  })

  it('counts the languages rather than listing them', () => {
    const shown = buttons(render({ languages: ['en', 'fr', 'de'] }))

    expect(shown.at(-1)).toContain('filters.language.count')
  })
})

describe('FilterMenus — in a toolbar', () => {
  it('leads the row with Clear, as over the map, away from the view’s own close', () => {
    const shown = buttons(render({ daysOfWeek: [2] }, {}, 'inline'))

    expect(shown[0]).toContain('aria-label="filters.chrome.clear"')
  })
})

describe('FilterSidePanel — open beside the list', () => {
  const side = (value: Partial<EventFilters> = {}) => {
    Object.assign(state, { filters: { ...DEFAULT_FILTERS, ...value }, scope: MIXED })

    return renderToStaticMarkup(<FilterSidePanel />)
  }

  it('asks every question at once, under its name, with no foot while nothing is chosen', () => {
    const html = side()

    expect(html).toContain('<aside aria-labelledby=')
    expect(html).toContain('filters.chrome.title')
    expect(html).toContain('filters.days.label')
    expect(html).not.toContain('>filters.chrome.clear<')
    expect(html).not.toContain('border-t border-gray-4')
  })

  // The list it narrows is beside it, so nothing offers to close onto the classes.
  it('offers Clear for an answer, and no Show or Close', () => {
    const html = side({ daysOfWeek: [2] })

    expect(html).toContain('>filters.chrome.clear<')
    expect(html).not.toContain('filters.chrome.show_classes')
    expect(html).not.toContain('common.chrome.close')
  })
})
