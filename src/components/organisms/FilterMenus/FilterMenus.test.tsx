import type { TFunction } from 'i18next'
import type { ToolbarVariant } from '@/components/atoms/Button'

import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { FilterMenus } from './FilterMenus'

import { DEFAULT_FILTERS, type EventFilters } from '@/lib/shape'

// Node-only SSR assertions (see `docs/testing.md`). Every menu is a closed portal here, so only the
// row and its buttons render, which is what these cases are about. The URL (the applied filters
// and the search params), copy and the scope are mocked at the boundary; the
// default scope names no language, so the Class language button has nothing to offer.

// One online and one in-person class: a scope the online-or-in-person question can narrow.
const MIXED = [
  { eventType: 'online', languages: [] },
  { eventType: 'offline', languages: [] },
]

const state = vi.hoisted(() => ({
  filters: {} as EventFilters,
  scope: undefined as unknown,
}))

vi.mock('@/hooks/use-place-name', () => ({
  usePlaceName: (slug: string | null) => (slug === 'london' ? 'London' : undefined),
}))
vi.mock('@/hooks/use-filters', () => ({
  useEventFilters: () => state.filters,
  useSetFilters: () => ({ setFilters() {}, clearFilters() {} }),
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/hooks/use-locale', async () =>
  (await import('@/test-support/mock-locale')).mockLocale({
    t: ((key: string) => key) as TFunction,
    countryName: (code) => (code === 'GB' ? 'United Kingdom' : undefined),
  }),
)
vi.mock('@/hooks/use-filter-counts', () => ({
  useFilterCounts: () => undefined,
  useFilterScope: () => state.scope,
}))

const render = (
  value: Partial<EventFilters> = {},
  { scope = MIXED as unknown } = {},
  variant: ToolbarVariant = 'floating',
) => {
  Object.assign(state, { filters: { ...DEFAULT_FILTERS, ...value }, scope })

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

describe('FilterMenus — a list scoped to a place', () => {
  const text = (html: string) => buttons(html).map((button) => button.replace(/<[^>]+>/g, ''))

  // The page is the place: no button names it, so none can let it go.
  it('never offers the place, and brings no Clear for it', () => {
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
        <FilterMenus layout={collapse ? 'collapse' : 'fit'} />
      </MemoryRouter>,
    )
    const probeEnd = '</div></div></div>'

    return html.slice(html.indexOf(probeEnd) + probeEnd.length)
  }

  it('shows the row where it fits', () => {
    expect(shown(false)).toContain('common.format.online')
    expect(shown(false)).not.toContain('lucide-funnel')
  })

  it('takes the one Filters button under the phone crossing, though the row would fit', () => {
    expect(shown(true)).toContain('lucide-funnel')
    expect(shown(true)).not.toContain('common.format.online')
  })
})
