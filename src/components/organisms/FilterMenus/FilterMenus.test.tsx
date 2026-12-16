import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { FilterMenus, FilterSideButton, FilterSidePanel } from './FilterMenus'

import { DEFAULT_FILTERS, type EventFilters } from '@/lib/shape'

// Node-only SSR assertions (see `docs/testing.md`). Every menu is a closed portal here, so only the
// row and its buttons render, which is what these cases are about. The URL (through the filter
// editor and the search params), copy and the scope are mocked at the boundary; the
// default scope names no language, so the Class language button has nothing to offer.

// One online and one in-person class: a scope the online-or-in-person question can narrow.
const MIXED = [
  { eventType: 'online', languages: [] },
  { eventType: 'offline', languages: [] },
]

const state = vi.hoisted(() => ({
  filters: {} as EventFilters,
  scope: undefined as unknown,
  answered: false,
}))

vi.mock('@/hooks/use-filter-editor', () => ({
  useFilterEditor: () => ({
    filters: state.filters,
    write() {},
    clear() {},
    answers: state.answered ? state.filters : { ...state.filters, region: null },
  }),
}))
vi.mock('@/hooks/use-place-name', () => ({
  usePlaceName: (slug: string | null) => (slug === 'london' ? 'London' : undefined),
}))
vi.mock('@/hooks/use-filters', () => ({ useEventFilters: () => state.filters }))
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
  { scope = MIXED as unknown, answered = false } = {},
  variant: 'inline' | 'floating' = 'floating',
) => {
  Object.assign(state, { filters: { ...DEFAULT_FILTERS, ...value }, scope, answered })

  return renderToStaticMarkup(
    <MemoryRouter>
      <FilterMenus variant={variant} />
    </MemoryRouter>,
  )
}

const buttons = (html: string) => html.match(/<button[^>]*>.*?<\/button>/g) ?? []
const filled = (button?: string) => Boolean(button?.includes('bg-primary-12'))

describe('FilterMenus — nothing chosen', () => {
  const html = render()

  // Where is the place search's question, so no button asks it.
  it('shows Online, unpressed, and When as a question, none filled, and no Clear', () => {
    const shown = buttons(html)

    expect(shown.map((button) => button.replace(/<[^>]+>/g, ''))).toEqual([
      'common.format.online',
      'filters.when.label',
    ])
    expect(shown[0]).toContain('aria-pressed="false"')
    expect(shown.some(filled)).toBe(false)
  })
})

describe('FilterMenus — Tuesday evening, online', () => {
  const [clear, online, when] = buttons(
    render({ daysOfWeek: [2], timeOfDay: ['evening'], format: 'online' }),
  )

  it('puts Clear first in the row', () => {
    expect(clear).toContain('aria-label="filters.chrome.clear"')
  })

  it('fills each answered button, and When names its answer', () => {
    expect(filled(online)).toBe(true)
    expect(online).toContain('aria-pressed="true"')
    expect(filled(when)).toBe(true)
    expect(when).toContain('Tue · filters.time.evening')
  })

  it('says the question before the answer to a screen reader', () => {
    expect(when).toMatch(/<span class="sr-only">filters\.when\.label: <\/span>Tue · /)
  })
})

describe('FilterMenus — results narrowed to a place', () => {
  const text = (html: string) => buttons(html).map((button) => button.replace(/<[^>]+>/g, ''))

  it('leads the row with the place as a pressed toggle, as Online is, not a menu', () => {
    const [, place] = buttons(render({ region: 'london' }, { answered: true }))

    expect(place).toMatch(/<span class="sr-only">filters\.place\.label: <\/span>London/)
    expect(place).toContain('aria-pressed="true"')
    expect(place).toContain('data-state="checked"')
    expect(place).not.toContain('aria-haspopup')
    expect(filled(place)).toBe(true)
  })

  // The place is an answer here, so it alone brings Clear, ahead of it.
  it('brings Clear, as any answer does', () => {
    expect(text(render({ region: 'london' }, { answered: true }))).toEqual([
      '',
      'filters.place.label: London',
      'common.format.online',
      'filters.when.label',
    ])
  })

  it('is left out where the place is the page’s own', () => {
    expect(text(render({ region: 'london' }))).toEqual([
      'common.format.online',
      'filters.when.label',
    ])
  })
})

describe('FilterMenus — Online', () => {
  it('is a button that opens no menu', () => {
    const [online] = buttons(render())

    expect(online).not.toContain('aria-haspopup')
  })

  it('is left out where every class here is in person', () => {
    const shown = buttons(render({}, { scope: [{ eventType: 'offline', languages: [] }] }))

    expect(shown.map((button) => button.replace(/<[^>]+>/g, ''))).toEqual(['filters.when.label'])
  })

  it('stays while pressed, so it can be let go', () => {
    const [, online] = buttons(render({ format: 'online' }, { scope: [] }))

    expect(online).toContain('aria-pressed="true"')
  })

  // A filled button alone did not read as on or off.
  it.each(['floating', 'inline'] as const)(
    'shows a switch, over %s, its knob across once pressed',
    (variant) => {
      const state = (button = '') =>
        /<span aria-hidden="true" class="[^"]*" data-state="(\w+)"><span/.exec(button)?.[1]
      const [off] = buttons(render({}, {}, variant))
      const [, on] = buttons(render({ format: 'online' }, {}, variant))

      expect(state(off)).toBe('unchecked')
      expect(state(on)).toBe('checked')
    },
  )

  it('keeps the toolbar’s light border while unpressed, as When’s', () => {
    const [online, when] = buttons(render({}, {}, 'inline'))

    expect(online).toContain('border-gray-6')
    expect(when).toContain('border-gray-6')
  })

  // A link or the phone's Filters can ask for in person, which this button does not offer.
  it('is not pressed for in person, which Clear undoes', () => {
    const [clear, online] = buttons(render({ format: 'offline' }))

    expect(clear).toContain('aria-label="filters.chrome.clear"')
    expect(online).toContain('aria-pressed="false"')
    expect(filled(online)).toBe(false)
  })
})

describe('FilterMenus — Class language', () => {
  const speaking = (...languages: string[]) => ({
    scope: languages.map((code) => ({ eventType: 'offline', languages: [code] })),
  })

  it('shows only where the classes are held in more than one language', () => {
    expect(render({}, speaking('en', 'fr'))).toContain('filters.language.label')
    expect(render({}, speaking('en', 'en'))).not.toContain('filters.language.label')
  })

  it('stays while answered, so a choice made elsewhere can be undone', () => {
    const shown = buttons(render({ languages: ['fr'] }, speaking('en', 'en')))

    expect(shown.at(-1)).toMatch(/filters\.language\.label: <\/span>fr/)
    expect(filled(shown.at(-1))).toBe(true)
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

describe('FilterMenus — the inline toolbar', () => {
  // What shows, past the hidden copy of the row that measures whether it fits.
  const shown = (collapse: boolean) => {
    Object.assign(state, { filters: DEFAULT_FILTERS, scope: MIXED })
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterMenus fit collapse={collapse} />
      </MemoryRouter>,
    )
    const probeEnd = '</div></div></div>'

    return html.slice(html.indexOf(probeEnd) + probeEnd.length)
  }

  it('shows the row where it fits', () => {
    expect(shown(false)).toContain('common.format.online')
    expect(shown(false)).not.toContain('literal-count')
  })

  it('takes the one Filters button under the phone crossing, though the row would fit', () => {
    expect(shown(true)).toContain('literal-count')
    expect(shown(true)).not.toContain('common.format.online')
  })
})

describe('FilterSidePanel — open beside the list', () => {
  const side = (value: Partial<EventFilters> = {}, answered = false) => {
    Object.assign(state, { filters: { ...DEFAULT_FILTERS, ...value }, scope: MIXED, answered })

    return renderToStaticMarkup(
      <MemoryRouter>
        <FilterSidePanel />
      </MemoryRouter>,
    )
  }

  it('leads with a place the results were narrowed to, pressed, so it can be let go', () => {
    const html = side({ region: 'london' }, true)
    const place = html.indexOf('filters.place.label')

    expect(place).toBeGreaterThan(-1)
    expect(place).toBeLessThan(html.indexOf('filters.format.label'))
    expect(html).toMatch(/aria-checked="true"[^>]*>.*?London/)
  })

  it('asks nothing of a place that is the page’s own', () => {
    expect(side({ region: 'london' })).not.toContain('filters.place.label')
  })

  it('offers Clear for the place alone where it is an answer, and none for the page’s own', () => {
    expect(buttons(side({ region: 'london' }, true)).join()).toContain('filters.chrome.clear<')
    expect(buttons(side({ region: 'london' })).join()).not.toContain('filters.chrome.clear<')
  })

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

  it('offers no Hide unless the page can fold it away', () => {
    expect(side()).not.toContain('filters.chrome.hide')
  })

  // A bare "Hide" would not say what goes.
  it('names its Hide by the word on it and the panel it hides', () => {
    Object.assign(state, { filters: DEFAULT_FILTERS, scope: MIXED })
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterSidePanel onHide={() => {}} />
      </MemoryRouter>,
    )
    const title = html.match(/<aside aria-labelledby="([^"]+)"/)?.[1]
    const hide = buttons(html).find((button) => button.includes('filters.chrome.hide'))

    expect(title).toBeDefined()
    expect(hide).toMatch(new RegExp(`aria-labelledby="[^"]+ ${title}"`))
  })
})

describe('FilterSideButton — the folded panel', () => {
  const button = (value: Partial<EventFilters> = {}, answered = false) => {
    Object.assign(state, { filters: { ...DEFAULT_FILTERS, ...value }, scope: MIXED, answered })

    return renderToStaticMarkup(<FilterSideButton onShow={() => {}} />)
  }

  it('says Filters, and counts the answers once there are some', () => {
    expect(button()).toContain('>filters.chrome.title<')
    expect(button({ daysOfWeek: [2], format: 'online' })).toContain('filters.chrome.title (2)')
  })

  // The place a list is scoped to is the place search's answer, which no filter asks.
  it('does not count the place', () => {
    expect(button({ format: 'offline', region: 'gb' })).toContain('filters.chrome.title (1)')
  })

  it('counts a place the results were narrowed to, which the panel takes back', () => {
    expect(button({ format: 'offline', region: 'gb' }, true)).toContain('filters.chrome.title (2)')
  })
})
