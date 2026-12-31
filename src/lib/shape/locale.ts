/**
 * Which of the published locales a language tag means. A pure string match and never a
 * translation, so it belongs here rather than in `config/`, and `../alternates.ts` can resolve a
 * host's `hreflang` rows with the same answer the widget gives its own page while `src/lib/` keeps
 * its no-i18n rule.
 */

/** The offered locale a tag means — exact, then its base language, then a variant of that — or none. */
export function matchLocale(
  requested: string | null | undefined,
  offered: readonly string[],
): string | undefined {
  const wanted = requested?.trim().toLowerCase()

  if (!wanted) return undefined

  const exact = offered.find((locale) => locale.toLowerCase() === wanted)

  if (exact) return exact

  const base = wanted.split('-')[0]

  return (
    offered.find((locale) => locale.toLowerCase() === base) ??
    offered.find((locale) => locale.toLowerCase().split('-')[0] === base)
  )
}
