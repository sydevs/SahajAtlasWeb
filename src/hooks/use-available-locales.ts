import type { AtlasConfig, Locale } from '@/types'

import { useQuery } from '@tanstack/react-query'

import { KNOWN_LOCALES } from '@/config/a11y/a11y'
import { atlasConfigQuery } from '@/config/api/fetch'

/**
 * An operator's published locales. Not a wish list: SahajCloud refuses to save one there until its
 * translations are published (sydevs/SahajCloud#705), so `resolveLocale` narrows against it
 * verbatim. None at all leaves the widget English.
 */
const publishedIn = ({ availableLocales }: AtlasConfig): readonly Locale[] => availableLocales ?? []

/**
 * The published locales, which are what the widget offers, or `null` until they are known.
 *
 * ⚠ **A FAILED read answers `KNOWN_LOCALES`, not English.** The page is already open in its
 * language, and losing this one read is no reason to re-read everything in another or to report a
 * German page as an English one. A language whose copy is really missing still ends in English, in
 * `applyLocale`.
 */
export function useAvailableLocales(): readonly Locale[] | null {
  // Plain `useQuery`, not a suspense read: choosing a language must never hold up the interface.
  // `select` answers one array per config, so a caller can depend on its identity.
  const { data, isFetched } = useQuery({ ...atlasConfigQuery(), select: publishedIn })

  return isFetched ? (data ?? KNOWN_LOCALES) : null
}
