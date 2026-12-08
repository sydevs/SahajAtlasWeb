import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { ActiveFilterChips } from './ActiveFilterChips'

// Node-only SSR assertions (`docs/testing.md`). The buttons beside the list are stubbed as shown
// or not, and the place is named without the region tree.
const buttons = vi.hoisted(() => ({ shown: false }))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ locale: 'en', formatLocale: 'en-GB' }),
}))
vi.mock('@/hooks/use-filter-buttons', () => ({ useFilterButtonsShown: () => buttons.shown }))
vi.mock('@/hooks/use-place-name', () => ({
  usePlaceName: (slug: string | null) => (slug === 'london' ? 'London' : undefined),
}))
vi.mock('@/hooks/use-filter-labels', () => ({
  useFilterLabels: () => ({ languages: 'English' }),
}))

const chips = (shown: boolean) => {
  buttons.shown = shown

  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/search?region=london&lang=en']}>
      <ActiveFilterChips />
    </MemoryRouter>,
  )
}

describe('ActiveFilterChips', () => {
  it('names every filter where no buttons show them', () => {
    expect(chips(false)).toContain('London')
    expect(chips(false)).toContain('English')
  })

  // The buttons name every answer but the place, which nothing else on the results says.
  it('keeps the place alone beside the filter buttons', () => {
    expect(chips(true)).toContain('London')
    expect(chips(true)).not.toContain('English')
  })
})
