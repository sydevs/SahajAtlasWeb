import type { AtlasConfig } from '@/types'

import { useQuery } from '@tanstack/react-query'

import { atlasConfigQuery } from '@/config/api/fetch'

/** English alone, which is what the widget offers whenever the set cannot be proven. */
const FALLBACK_LOCALES = ['en']

const localesFrom = (config: AtlasConfig | undefined): string[] => {
  const offered = config?.availableLocales?.filter((locale) => locale.trim() !== '')

  return offered?.length ? offered : FALLBACK_LOCALES
}

/**
 * This is the set of languages the widget offers, as an operator chose it.
 *
 * `sy-atlas-config.availableLocales` is not a wish list: SahajCloud refuses to save a locale there
 * until that locale's translations are PUBLISHED (sydevs/SahajCloud#705). So a detected language
 * it holds is one the widget can render, and `preferredLocale` narrows against it verbatim.
 *
 * ⚠ **Anything unusable becomes `['en']`, never a guess.** A failed read, an empty array, a record
 * saved before the field existed — each one means the same thing here: we cannot prove any other
 * language is published. Switching to one anyway would fetch a bundle that answers in English
 * under a foreign `<html lang>`, which is worse than English declared as English. And the failure is not
 * isolated: a CMS that cannot answer this cannot have answered `clients/me` either, so by the time
 * this matters the viewer is already looking at the error fallback.
 *
 * This is a plain `useQuery`, not a suspense read. Choosing a language must never hold up the
 * interface, and a widget that boots in English and switches a beat later still works perfectly.
 */
export function useAvailableLocales(): string[] {
  const { data } = useQuery(atlasConfigQuery())

  return localesFrom(data)
}
