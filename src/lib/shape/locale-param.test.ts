import { describe, expect, it } from 'vitest'

import { LOCALE_PARAM } from './locale-param'

describe('LOCALE_PARAM', () => {
  // It is the one definition, imported by `config/i18n-options.ts` for `lookupQuerystring`, and
  // it is the name documented to hosts and carried by the SEO endpoint's `hreflang` links.
  it('is the name the detector reads', () => {
    expect(LOCALE_PARAM).toBe('locale')
  })
})
