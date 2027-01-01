import { createInstance } from 'i18next'
import { describe, it, expect, beforeAll } from 'vitest'

import { i18nSharedOptions, listedLocales, localeList } from './i18n-options'

import { matchLocale } from '@/lib/shape/locale'

// `i18n-options` is the side-effect-free config shared by the app's instance, `i18n.ts`, and the Storybook story instance.
// So its Ruby-style `%{...}` interpolation, shared with SahajCloud, which owns every string, and its `en` fallback can never drift between the two.
// This suite boots a standalone instance with inline resources to lock that contract.

let i18n: ReturnType<typeof createInstance>

beforeAll(async () => {
  i18n = createInstance()
  await i18n.init({
    ...i18nSharedOptions,
    lng: 'fr',
    resources: {
      en: {
        translation: { greeting: 'Hello %{name}', onlyEnglish: 'English only', blank: 'English' },
      },
      fr: { translation: { greeting: 'Bonjour %{name}', blank: '' } },
    },
  })
})

describe('i18nSharedOptions', () => {
  it('interpolates Ruby-style %{var} placeholders, not the i18next default {{var}}', () => {
    expect(i18n.t('greeting' as never, { name: 'Atlas' })).toBe('Bonjour Atlas')
  })

  it('falls back to en for keys missing in the active language', () => {
    expect(i18n.t('onlyEnglish' as never)).toBe('English only')
  })

  // i18next 27's default falls back instead. Whether blank copy should fall back to English is a
  // copy decision (#92 is the case for it), not one a library upgrade gets to make.
  it('renders a blank translation blank, rather than falling back to en', () => {
    expect(i18n.t('blank' as never)).toBe('')
  })

  it('resolves text direction via i18next (feeds the widget root dir attr)', () => {
    expect(i18n.dir('en')).toBe('ltr')
    expect(i18n.dir('pt-BR')).toBe('ltr')
    expect(i18n.dir('ar')).toBe('rtl')
    expect(i18n.dir('fa')).toBe('rtl')
  })
})

/** The narrowing i18next's `supportedLngs` did, until #198 moved the published locales into SahajCloud. */
describe('matchLocale', () => {
  const available = ['en', 'de', 'fr', 'pt-BR']

  it('takes an exact match, whatever its case', () => {
    expect(matchLocale('PT-br', available)).toBe('pt-BR')
  })

  it('resolves a regional tag to its base language', () => {
    expect(matchLocale('de-DE', available)).toBe('de')
  })

  it('resolves a base tag to the only regional variant on offer', () => {
    // The alternative is English. `pt` asked for Portuguese, and pt-BR is Portuguese.
    expect(matchLocale('pt', available)).toBe('pt-BR')
  })

  it('answers nothing for a language nobody publishes, or for no language', () => {
    expect(matchLocale('it', available)).toBeUndefined()
    expect(matchLocale(undefined, available)).toBeUndefined()
    expect(matchLocale('   ', available)).toBeUndefined()
    expect(matchLocale('de', [])).toBeUndefined()
  })
})

describe('a host’s locale list', () => {
  const offered = ['en', 'fr', 'de', 'pt-BR']

  it('reads a comma-separated locale, trimmed, with empty items dropped', () => {
    expect(localeList(' en, fr ,,de ')).toEqual(['en', 'fr', 'de'])
    expect(localeList('fr')).toEqual(['fr'])
    expect(localeList('')).toEqual([])
    expect(localeList(undefined)).toEqual([])
  })

  it('keeps the listed languages the operator published, in the host’s order, once each', () => {
    expect(listedLocales(['de', 'zz', 'EN', 'pt', 'de-AT'], offered)).toEqual(['de', 'en', 'pt-BR'])
  })
})
