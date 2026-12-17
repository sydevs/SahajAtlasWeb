import { useQuery } from '@tanstack/react-query'

import { regionsQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'

/** What a tree reader may add to the contract. Everything else is the contract's (`fetch.ts`). */
type RegionsReadOptions = {
  /** `false` reads the cache only. */
  enabled?: boolean
}

/**
 * The region tree's half of the pairing `useFeed` (`use-feed.ts`) documents: every screen that
 * OBSERVES the tree reads it here, so the locale in its key has one source.
 *
 * The imperative readers keep the factory, since `getQueryData` observes nothing: `DrawerStack`,
 * `BackButton`, the place search's pick and the live-preview writes.
 */
export const useRegions = (options?: RegionsReadOptions) => {
  const { locale } = useLocale()

  return useQuery({ ...regionsQuery(locale), ...options })
}
