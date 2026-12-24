import { useQuery } from '@tanstack/react-query'

import { regionsQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'

/**
 * Every screen that OBSERVES the region tree reads it here, so the locale in its key has one
 * source, as `useFeed` does for the feed. `enabled: false` reads the cache only.
 */
export const useRegions = (options?: { enabled?: boolean }) => {
  const { locale } = useLocale()

  return useQuery({ ...regionsQuery(locale), ...options })
}
