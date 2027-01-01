import type { Locale } from '@/types'
import type { TFunction } from 'i18next'

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { LanguageMenu } from './LanguageMenu'

// Node-only SSR (see `docs/testing.md`): the menu is a closed portal, so only the trigger renders.
// The listed set and the active language are mocked at the boundary.
const state = vi.hoisted(() => ({ listed: [] as string[], locale: 'en' as Locale }))

vi.mock('@/hooks/use-available-locales', () => ({ useAvailableLocales: () => state.listed }))
vi.mock('@/config/embed', () => ({
  default: {
    get config() {
      return { locale: state.listed.join(',') }
    },
  },
}))
vi.mock('@/hooks/use-locale', async () =>
  (await import('@/test-support/mock-locale')).mockLocale(() => ({
    t: ((key: string) => key) as TFunction,
    locale: state.locale,
  })),
)

const render = (listed: string[], locale: Locale, variant?: 'header') => {
  Object.assign(state, { listed, locale })

  return renderToStaticMarkup(<LanguageMenu variant={variant} />)
}

describe('LanguageMenu', () => {
  it('shows only where the host lists two published languages', () => {
    expect(render([], 'en')).toBe('')
    expect(render(['fr'], 'fr')).toBe('')
    expect(render(['en', 'fr'], 'fr')).toContain('<button')
  })

  it('shows the current language’s code, and names it in itself for a screen reader', () => {
    const html = render(['en', 'fr', 'pt-BR'], 'fr')

    expect(html).toContain('common.chrome.display_language')
    expect(html).toContain('lang="fr">Français</span>')
    expect(html).toMatch(/<\/span>FR<svg/)
    // A regional language reads as the listed one it resolves to.
    expect(render(['en', 'pt-BR'], 'pt-BR')).toMatch(/<\/span>PT<svg/)
  })

  it('names a header’s icon-only control in full', () => {
    expect(render(['en', 'de'], 'de', 'header')).toContain(
      'aria-label="common.chrome.display_language: Deutsch"',
    )
  })
})
