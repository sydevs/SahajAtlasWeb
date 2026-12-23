import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { LanguageMenu } from './LanguageMenu'

// Node-only SSR (see `docs/testing.md`): the menu is a closed portal, so only the trigger renders.
// The listed set and the active language are mocked at the boundary.
const state = vi.hoisted(() => ({ listed: [] as string[], locale: 'en' }))

vi.mock('@/hooks/use-available-locales', () => ({ useAvailableLocales: () => state.listed }))
vi.mock('@/config/embed', () => ({
  default: {
    get config() {
      return { locale: state.listed.join(',') }
    },
  },
}))
vi.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: state.locale }),
}))

const render = (listed: string[], locale: string, header?: { isIconOnly: true }) => {
  Object.assign(state, { listed, locale })

  return renderToStaticMarkup(<LanguageMenu header={header} />)
}

describe('LanguageMenu', () => {
  it('shows only where the host lists two published languages', () => {
    expect(render([], 'en')).toBe('')
    expect(render(['fr'], 'fr')).toBe('')
    expect(render(['en', 'fr'], 'fr')).toContain('<button')
  })

  it('shows the current language’s code, and names it in itself for a screen reader', () => {
    const html = render(['en', 'fr', 'pt-BR'], 'fr')

    expect(html).toContain('common.a11y.display_language')
    expect(html).toContain('lang="fr">Français</span>')
    expect(html).toMatch(/<\/span>FR<svg/)
  })

  it('reads a regional language as the listed one it resolves to', () => {
    expect(render(['en', 'pt-BR'], 'pt-BR')).toMatch(/<\/span>PT<svg/)
  })

  it('names a header’s icon-only control in full', () => {
    expect(render(['en', 'de'], 'de', { isIconOnly: true })).toContain(
      'aria-label="common.a11y.display_language: Deutsch"',
    )
  })
})
