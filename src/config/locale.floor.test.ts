import { describe, it, expect, vi, beforeEach } from 'vitest'

import i18n from './i18n'
import { applyLocale } from './locale'
import { DECLARED_ENGLISH } from './translations'

/**
 * The declaration's English is a FLOOR under every bundle SahajCloud serves (#559).
 *
 * The reason it has to be: the declaration is this repo's, and SahajCloud reconciles it on its
 * own next boot (sydevs/SahajCloud#1317). So between a merge here and that boot there is a window
 * in which a key the widget reads is one the CMS has never heard of — and a bundle that replaced
 * the bundled English wholesale would render that key as its own dotted name, in front of a
 * visitor, on every host page.
 *
 * ⚠ **Two different mechanisms hold the floor, and only one of them is ours.** For a translated
 * locale it is i18next's `fallbackLng`. For **English** it is `applyBundle`'s `deep` flag
 * (`config/locale.ts`), because the CMS's English lands on the same locale the declaration
 * already filled — a shallow add replaces that whole namespace. Both are asserted, and the
 * English one is the one a one-word edit can lose.
 *
 * ⚠ **This drives the real i18next**, unlike `locale.test.ts` beside it, which mocks the instance
 * to drive the single writer's ORDERING. Reading the arguments `addResourceBundle` was called
 * with cannot answer this: what the flags mean is the library's, so a spec that restates them
 * proves only that the call was not edited.
 */
const { getQueryData, ensureQueryData } = vi.hoisted(() => ({
  getQueryData: vi.fn(),
  ensureQueryData: vi.fn(),
}))

vi.mock('./i18n', async () => {
  const { createInstance } = await import('i18next')
  const { bootResources, i18nSharedOptions } = await import('./i18n-options')

  const instance = createInstance()

  await instance.init({ ...i18nSharedOptions, lng: 'en', resources: bootResources })

  return { default: instance }
})
vi.mock('./query-client', () => ({ queryClient: { getQueryData, ensureQueryData } }))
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
  ensureQueryData.mockReset()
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
