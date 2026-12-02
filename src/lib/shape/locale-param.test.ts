import { describe, expect, it } from 'vitest'

import { LOCALE_PARAM, pageLocaleOverride } from './locale-param'

// The offered set is an operator's, held in SahajCloud and read at runtime (#198). This is a
// stand-in for one, so the assertions below describe behaviour rather than today's CMS row.
const OFFERED_LOCALES = ['cs', 'de', 'en', 'es', 'fr', 'hu', 'nl', 'pt-BR', 'ru', 'uk']

describe('LOCALE_PARAM', () => {
  // It is the one definition, imported by `config/i18n-options.ts` for `lookupQuerystring`, and
  // it is the name documented to hosts and carried by the SEO endpoint's `hreflang` links.
  it('is the name the detector reads', () => {
    expect(LOCALE_PARAM).toBe('locale')
  })
})

describe('pageLocaleOverride', () => {
  const override = (search: string) => pageLocaleOverride(search, OFFERED_LOCALES)

  it('is undefined when the page names no language', () => {
    expect(override('')).toBeUndefined()
    expect(override('?atlas=/gb/london')).toBeUndefined()
    expect(override('?locale=')).toBeUndefined()
    expect(override('?locale=%20')).toBeUndefined()
  })

  it('accepts a language the widget actually ships', () => {
    expect(override('?locale=fr')).toBe('fr')
    expect(override('?locale=ru')).toBe('ru')
  })

  it('resolves a regional tag by its base, the way i18next does', () => {
    expect(override('?locale=de-DE')).toBe('de')
    expect(override('?locale=pt-BR')).toBe('pt-BR')
  })

  // The load-bearing rejection. An unshipped code falls back to English via `preferredLocale`, so
  // treating its mere presence as a viewer's choice would suppress a host's own `locale=fr` in
  // favour of English — worse than either party asked for.
  it('rejects a language the widget does not ship, rather than counting it as a choice', () => {
    expect(override('?locale=zz')).toBeUndefined()
    expect(override('?locale=klingon')).toBeUndefined()
  })

  // This function and `preferredLocale` (`config/i18n-options.ts`) answer the same question —
  // does this tag resolve against the offered set — and they cannot share code, because
  // `lib/shape` imports nothing from `config/` (see the module docblock). Two copies of one rule
  // is a standing invitation to drift, and they HAD drifted on exactly one input: case.
  // `preferredLocale` case-folds, so `PT-br` resolves to `pt-BR` there and its spec says so.
  // Here it used to miss, and a miss is not "fall back to English" — it hands the decision to
  // `defaultLocale`, so a host's script `locale=fr` would win over a page URL asking for Portuguese.
  it('matches case-insensitively, as preferredLocale does', () => {
    expect(override('?locale=PT-br')).toBe('pt-BR')
    expect(override('?locale=FR')).toBe('fr')
    expect(override('?locale=DE-de')).toBe('de')
  })
})
