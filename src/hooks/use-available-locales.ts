import { useQuery } from '@tanstack/react-query'

import { KNOWN_LOCALES } from '@/config/a11y/a11y'
import { atlasConfigQuery } from '@/config/api/fetch'

/**
 * The published locales: what the widget offers, as an operator chose them. `null` until the config
 * read settles.
 *
 * `sy-atlas-config.availableLocales` is not a wish list: SahajCloud refuses to save a locale there
 * until that locale's translations are PUBLISHED (sydevs/SahajCloud#705), so `preferredLocale`
 * narrows against it verbatim. An empty one publishes nothing, which leaves English.
 *
 * ⚠ **A FAILED read answers every locale SahajCloud defines, not English.** The page is already
 * open in its language, and an outage of this one read is no reason to re-read everything in
 * another or to report a German page as an English one. A translation that is really missing still
 * ends in English, in `applyLocale`.
 */
export function useAvailableLocales(): readonly string[] | null {
  // Plain `useQuery`, not a suspense read: choosing a language must never hold up the interface.
  const { data, isFetched } = useQuery(atlasConfigQuery())

  if (!isFetched) return null
  if (!data) return KNOWN_LOCALES

  const published = data.availableLocales?.filter((locale) => locale.trim() !== '')

  return published?.length ? published : ['en']
}
