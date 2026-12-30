import { createInstance } from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { expect, it } from 'vitest'

import { useLocale } from './use-locale'

const i18n = createInstance()

void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: { en: { translation: { word: 'One' } } },
  initAsync: false,
})

const copyRevision = (): number => {
  let seen = -1
  const Probe = () => {
    seen = useLocale().copyRevision

    return null
  }

  renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(Probe)))

  return seen
}

// A translations Live Preview session adds a bundle on every keystroke and never switches language.
it('counts a bundle that lands with no language change', () => {
  const before = copyRevision()

  i18n.addResourceBundle('en', 'translation', { word: 'Two' }, true, true)

  expect(copyRevision()).toBeGreaterThan(before)
})
