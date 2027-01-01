import type { AtlasConfig } from '@/types'

import { useQuery } from '@tanstack/react-query'

import { KNOWN_LOCALES } from '@/config/a11y/a11y'
import { atlasConfigQuery } from '@/config/api/fetch'

/**
 * An operator's published locales, or English where the field is empty. Not a wish list: SahajCloud
 * refuses to save one there until its translations are published (sydevs/SahajCloud#705), so
 * `preferredLocale` narrows against it verbatim.
 */
const publishedIn = ({ availableLocales }: AtlasConfig): readonly string[] => {
  const published = availableLocales?.filter((locale) => locale.trim() !== '')

  return published?.length ? published : ['en']
}

/**
 * The published locales, which are what the widget offers, or `null` until they are known.
 *
 * ⚠ **A FAILED read answers `KNOWN_LOCALES`, not English.** The page is already open in its
 * language, and losing this one read is no reason to re-read everything in another or to report a
 * German page as an English one. A language whose copy is really missing still ends in English, in
 * `applyLocale`.
 */
export function useAvailableLocales(): readonly string[] | null {
  // Plain `useQuery`, not a suspense read: choosing a language must never hold up the interface.
  // `select` answers one array per config, so a caller can depend on its identity.
  const { data, isFetched } = useQuery({ ...atlasConfigQuery(), select: publishedIn })

  return isFetched ? (data ?? KNOWN_LOCALES) : null
}
