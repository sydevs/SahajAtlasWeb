import type { Locale } from '@/types'

/** A tag's base language, lower case: `pt` of `pt-BR`. */
export const baseLanguage = (tag: string): string => tag.split('-')[0].toLowerCase()

/**
 * The locale a language tag names, English where i18next has none yet. Typed as SahajCloud's own
 * union because the codes match one to one: a language it lacks is added there
 * (sydevs/SahajCloud#578), never remapped here, and a code it does not recognise answers in its
 * default.
 */
export const localeOf = (language: string | undefined): Locale => (language || 'en') as Locale

/**
 * The offered locale a tag means — exact, then its base language, then a variant of that — or none.
 *
 * Here and not in `config/`, so a host's `hreflang` rows (`lib/embed-report/`) resolve as the
 * widget's own page does while `src/lib/` keeps its no-i18n rule.
 */
export function matchLocale<T extends string>(
  requested: string | null | undefined,
  offered: readonly T[],
): T | undefined {
  const wanted = requested?.trim().toLowerCase()

  if (!wanted) return undefined

  const exact = offered.find((locale) => locale.toLowerCase() === wanted)

  if (exact) return exact

  const base = baseLanguage(wanted)

  return (
    offered.find((locale) => locale.toLowerCase() === base) ??
    offered.find((locale) => baseLanguage(locale) === base)
  )
}
