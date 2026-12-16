import { describe, it, expect, vi, beforeEach } from 'vitest'

import i18n from './i18n'
import { applyLocale } from './locale'
import { DECLARED_ENGLISH } from './translations'

/**
 * The declaration's English is a FLOOR under every bundle SahajCloud serves (#559): the declaration
 * is this repo's, and SahajCloud learns it only once the sync PR copying it there merges and
 * deploys (sydevs/claude-workflow#335, sydevs/SahajCloud#1377/#1317), so a bundle that replaced the
 * declared English wholesale would render a new key as its own dotted name to a visitor.
 */

/**
 * ⚠ **Two mechanisms hold the floor, and only one is ours**: `fallbackLng` for a translated locale,
 * and `applyBundle`'s `deep` flag (`config/locale.ts`) for ENGLISH, where the CMS's English lands
 * on the locale the declaration already filled and a shallow add replaces the whole namespace.
 * ⚠ **This drives the real i18next**, unlike `locale.test.ts`, which mocks the instance instead.
 */
const { getQueryData } = vi.hoisted(() => ({ getQueryData: vi.fn() }))

vi.mock('./i18n', async () => {
  const { englishInstance } = await import('@/test-support/english-t')

  return { default: await englishInstance() }
})
vi.mock('./query-client', () => ({
  queryClient: { getQueryData, ensureQueryData: vi.fn() },
}))
vi.mock('./api/fetch', () => ({
  translationsQuery: (locale: string) => ({ queryKey: ['translations', locale] }),
}))
vi.mock('@/lib/report', () => ({ reportInternalError: vi.fn() }))

// One key the bundles below carry, and one they do not. Both read off the declaration, so a
// rename moves them with it rather than leaving this spec asserting a key nobody declares.
const TRANSLATED = 'common.chrome.back'
const OMITTED = 'common.chrome.close'

const partialBundle = (value: string) => ({ common: { chrome: { back: value } } })

beforeEach(() => {
  getQueryData.mockReset()
})

// ⚠ The translated case runs FIRST, because the instance is shared and only the English case
// writes the namespace the other one falls back to. The other order made one defect fail both,
// which reads as two findings.
describe('the bundled English under a SahajCloud bundle', () => {
  it('answers for a key a translated bundle omits', async () => {
    getQueryData.mockReturnValue(partialBundle('Retour'))

    await applyLocale('fr', ['en', 'fr'])

    expect(i18n.t(TRANSLATED)).toBe('Retour')
    expect(i18n.t(OMITTED)).toBe(DECLARED_ENGLISH.common.chrome.close)
  })

  it('stays in place for a key the English bundle omits', async () => {
    getQueryData.mockReturnValue(partialBundle('Go back'))

    await applyLocale('en', ['en'])

    expect(i18n.t(TRANSLATED)).toBe('Go back')
    expect(i18n.t(OMITTED)).toBe(DECLARED_ENGLISH.common.chrome.close)
  })
})
