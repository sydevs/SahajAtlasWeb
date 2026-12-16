import { useQuery } from '@tanstack/react-query'

import { regionsQuery } from '@/config/api'
import { useLocale } from '@/hooks/use-locale'

/** What a tree reader may add to the contract. Everything else is the contract's (`fetch.ts`). */
type RegionsReadOptions = {
  /** `false` reads the cache only: the chrome, the climb, the geocoder's region match. */
  enabled?: boolean
}

/**
 * Every screen that OBSERVES the region tree reads it here, so the locale in its key has one
 * source. A reader pairing the contract with a locale of its own is how the divergent key
 * `docs/rules/data-layer.md` warns about would get built: a cache-only read under it misses in
 * silence, with every check still green.
 *
 * The imperative readers keep the factory, since `getQueryData` observes nothing: `DrawerStack`,
 * `BackButton`, the place search's pick and the live-preview writes.
 */
export const useRegions = (options?: RegionsReadOptions) => {
  const { locale } = useLocale()

  return useQuery({ ...regionsQuery(locale), ...options })
}
