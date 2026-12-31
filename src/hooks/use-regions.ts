import { useQuery } from '@tanstack/react-query'

import { regionsQuery } from '@/config/api'
import { useServedLocale } from '@/hooks/use-served-locale'

/**
 * Every screen that OBSERVES the region tree without suspending reads it here, so the locale in
 * its key has one source, as `useFeed` does for the feed. `enabled: false` reads the cache only.
 * A suspending read cannot go through a `useQuery` hook: `SearchView`'s `PlacePage` is the one.
 */
export const useRegions = (options?: { enabled?: boolean }) => {
  const locale = useServedLocale()

  return useQuery({ ...regionsQuery(locale), ...options })
}
