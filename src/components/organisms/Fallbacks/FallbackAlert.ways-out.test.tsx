import type { TFunction } from 'i18next'

import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useFilterWaysOut } from './FallbackAlert'

import { Alert } from '@/components/atoms/Alert'
import { DEFAULT_FILTERS, type EventFilters, type FilterRecovery } from '@/lib/shape'

// Node-only SSR assertions (`docs/testing.md`). Copy, the URL filters and the counts are mocked at
// the boundary, so each case says only what the banner offers.
let recovery: FilterRecovery | null = null
let applied: EventFilters = DEFAULT_FILTERS

// `initReactI18next` too: the hook sits in `FallbackAlert.tsx`, whose import graph reaches
// `config/i18n`, which boots the instance at module scope.
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}(${Object.values(values).join(',')})` : key,
  }),
}))
vi.mock('@/hooks/use-locale', async () =>
  (await import('@/test-support/mock-locale')).mockLocale({
    t: ((key: string) => key) as TFunction,
  }),
)
vi.mock('@/hooks/use-filters', () => ({
  useEventFilters: () => applied,
  useSetFilters: () => ({ clearFilters: () => {}, setFilters: () => {} }),
}))
vi.mock('@/hooks/use-filter-counts', () => ({
  useFilterCounts: () => ({ recovery }),
}))

function Banner() {
  return <Alert actions={useFilterWaysOut()} />
}

beforeEach(() => {
  recovery = null
  applied = { ...DEFAULT_FILTERS, daysOfWeek: [1], languages: ['ja'] }
})

describe('useFilterWaysOut', () => {
  it('offers the one removal before Clear filters', () => {
    recovery = { group: 'days', count: 3, patch: { daysOfWeek: [] } }
    const html = renderToStaticMarkup(<Banner />)

    expect(html.indexOf('filters.chrome.widen')).toBeGreaterThan(-1)
    expect(html.indexOf('filters.chrome.widen')).toBeLessThan(html.indexOf('filters.chrome.clear'))
  })

  it('offers only the removal where it takes the only answer', () => {
    applied = { ...DEFAULT_FILTERS, languages: ['ja'] }
    recovery = { group: 'languages', count: 3, patch: { languages: [] } }
    const html = renderToStaticMarkup(<Banner />)

    expect(html).toContain('filters.chrome.widen')
    expect(html).not.toContain('filters.chrome.clear')
  })

  it('leaves Clear filters as the only way out when no single removal helps', () => {
    const html = renderToStaticMarkup(<Banner />)

    expect(html).not.toContain('filters.chrome.widen')
    expect(html).toContain('filters.chrome.clear')
  })
})
