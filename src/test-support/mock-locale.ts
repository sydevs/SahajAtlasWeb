import type { useLocale } from '@/hooks/use-locale'

import { useTranslation } from 'react-i18next'

type LocaleValues = ReturnType<typeof useLocale>

/**
 * An English `useLocale` for a spec that renders without an i18next instance. Its `t` is
 * `useTranslation`'s, as the real hook's is, so a spec mocks the copy once, on `react-i18next`.
 * `values` is a function where the spec moves one between renders.
 *
 *     vi.mock('@/hooks/use-locale', async () =>
 *       (await import('@/test-support/mock-locale')).mockLocale({ formatRegion: 'BR' }),
 *     )
 */
export const mockLocale = (values: Partial<LocaleValues> | (() => Partial<LocaleValues>) = {}) => ({
  useLocale: (): LocaleValues => ({
    t: useTranslation().t,
    locale: 'en',
    copyRevision: 0,
    formatLocale: 'en-US',
    formatRegion: 'US',
    languageCode: 'en',
    languageLabel: (code) => code,
    countryName: () => undefined,
    ...(typeof values === 'function' ? values() : values),
  }),
})
