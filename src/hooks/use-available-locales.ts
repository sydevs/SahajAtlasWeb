import type { AtlasConfig } from '@/types'

import { useQuery } from '@tanstack/react-query'

import { atlasConfigQuery } from '@/config/api/fetch'

/** English alone, which is what the widget offers whenever the set cannot be proven. */
const FALLBACK_LOCALES = ['en']

const localesFrom = (config: AtlasConfig): string[] => {
  const offered = config.availableLocales?.filter((locale) => locale.trim() !== '')

  return offered?.length ? offered : FALLBACK_LOCALES
}

/**
 * This is the set of languages the widget offers, as an operator chose it.
 *
 * `sy-atlas-config.availableLocales` is not a wish list: SahajCloud refuses to save a locale there
 * until that locale's translations are PUBLISHED (sydevs/SahajCloud#705), so a language it holds
 * is one the widget can render, and `preferredLocale` narrows against it verbatim.
 *
 * ⚠ **Anything unusable becomes `['en']`, never a guess.** A failed read, an empty array or a
 * record saved before the field existed all mean the same thing: no other language is provably
 * published, and switching to one anyway would answer in English under a foreign `<html lang>`.
 */
export function useAvailableLocales(): string[] {
  // Plain `useQuery`, not a suspense read: choosing a language must never hold up the interface.
  // `select` keeps one array until the set changes, so an effect can depend on it.
  const { data } = useQuery({ ...atlasConfigQuery(), select: localesFrom })

  return data ?? FALLBACK_LOCALES
}
