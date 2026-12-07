import { afterEach, describe, it, expect, vi } from 'vitest'
import i18next from 'i18next'

import livePreview, { LIVE_PREVIEW_INACTIVE } from './protocol'
import { keyMarks, startTranslationsPreview } from './translations'
import { liveStrings, readMarks, stripMarks } from './translation-preview'

import { TRANSLATION_SELECT } from '@/config/api/fetch'

vi.mock('./translation-preview', async (original) => ({
  ...(await original<typeof import('./translation-preview')>()),
  createTranslationHighlighter: () => ({ focus: () => 0 }),
}))

describe('the strings a translations preview takes from the form', () => {
  // The source's own spec substitutes a hand-written select, so only this repo can assert that
  // the tabs SahajCloud's server reads — `emails`, `seo`, `event.auto_title` — never reach a
  // preview bundle.
  it('keeps only the tabs the widget reads', () => {
    const data = {
      id: 1,
      _status: 'draft',
      countries: { title: 'Cours gratuits' },
      emails: { confirmation_subject: 'Inscrit' },
      seo: { root_title: 'Atlas' },
      event: {
        display: { register_now: "S'inscrire" },
        auto_title: { morning: 'Matin' },
      },
    }

    expect(liveStrings(data, TRANSLATION_SELECT)).toEqual({
      countries: { title: 'Cours gratuits' },
      event: { display: { register_now: "S'inscrire" } },
    })
  })

  it('leaves an empty field to the fallback the fetched bundle already holds', () => {
    const data = { countries: { title: '', locating: ' ', near_city: 'Près' } }

    expect(liveStrings(data, TRANSLATION_SELECT)).toEqual({
      countries: { near_city: 'Près' },
    })
  })
})

describe('the key mark on every translated string', () => {
  const marked = async () => {
    const i18n = i18next.createInstance()

    await i18n.use(keyMarks).init({
      lng: 'en',
      postProcess: ['translationKeyMark'],
      postProcessPassResolved: true,
      resources: {
        en: {
          translation: {
            filters: { chrome: { show_classes_one: '1 class', show_classes_other: '%{count}' } },
            submit: { misplaced: { free_words: 'free, gratis' } },
            common: { a11y: { loading: 'Loading' }, chrome: { back: 'Back' } },
          },
        },
      },
      interpolation: { prefix: '%{', suffix: '}' },
    })

    return i18n
  }

  it('names the key the string was declared under, plural forms included', async () => {
    const i18n = await marked()

    expect(readMarks(i18n.t('common.chrome.back'))).toEqual(['common.chrome.back'])
    expect(readMarks(i18n.t('filters.chrome.show_classes', { count: 3 }))).toEqual([
      'filters.chrome.show_classes',
    ])
    expect(stripMarks(i18n.t('filters.chrome.show_classes', { count: 3 }))).toBe('3')
  })

  it('leaves data and screen-reader strings as they are', async () => {
    const i18n = await marked()

    expect(i18n.t('submit.misplaced.free_words')).toBe('free, gratis')
    expect(i18n.t('common.a11y.loading')).toBe('Loading')
  })
})

describe('the form strings a translations session holds', () => {
  afterEach(() => {
    Object.assign(livePreview, LIVE_PREVIEW_INACTIVE)
    vi.unstubAllGlobals()
  })

  it('survive a bundle the widget fetches after them', async () => {
    const i18n = i18next.createInstance()
    const resources = { fr: { translation: { countries: { title: 'Saved' } } } }

    await i18n.init({ lng: 'fr', resources })

    let deliver: (event: Partial<MessageEvent>) => void = () => {}

    vi.stubGlobal('document', {})
    vi.stubGlobal('window', {
      addEventListener: (_: string, listener: typeof deliver) => (deliver = listener),
      parent: { postMessage: () => {} },
    })
    Object.assign(livePreview, { active: true, scope: 'sy-atlas-translations' })

    startTranslationsPreview({
      i18n,
      ready: () => {},
      select: TRANSLATION_SELECT,
      serverOrigin: 'https://cms.example',
    })
    deliver({
      data: {
        data: { countries: { title: 'Typed' } },
        globalSlug: 'sy-atlas-translations',
        locale: 'fr',
        type: 'payload-live-preview',
      },
      origin: 'https://cms.example',
    })
    i18n.addResourceBundle('fr', 'translation', { countries: { title: 'Fetched' } }, true, true)

    expect(stripMarks(i18n.t('countries.title'))).toBe('Typed')
  })
})
