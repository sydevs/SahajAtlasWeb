import type { ReactNode } from 'react'

import { createInstance } from 'i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider, initReactI18next } from 'react-i18next'

import { bootResources, i18nSharedOptions } from '@/config/i18n-options'

export const testI18n = createInstance()

// Synchronous: the resources are in memory, so a server render reads them at once.
void testI18n.use(initReactI18next).init({
  ...i18nSharedOptions,
  lng: 'en',
  initAsync: false,
  resources: bootResources,
})

/** Server-renders an atom that speaks, inside an English instance built from the boot resources. */
export const renderWithI18n = (node: ReactNode) =>
  renderToStaticMarkup(<I18nextProvider i18n={testI18n}>{node}</I18nextProvider>)
