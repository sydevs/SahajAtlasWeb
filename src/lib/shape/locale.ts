/**
 * The offered locale a tag means — exact, then its base language, then a variant of that — or none.
 *
 * Here and not in `config/`, so a host's `hreflang` rows (`lib/embed-report/`) resolve as the
 * widget's own page does while `src/lib/` keeps its no-i18n rule.
 */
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
