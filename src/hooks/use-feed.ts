import { useQuery } from '@tanstack/react-query'

import { geojsonQuery } from '@/config/api'
import { useServedLocale } from '@/hooks/use-served-locale'

/** What a feed reader may add to the contract. Everything else is the contract's (`fetch.ts`). */
type FeedReadOptions = {
  /** `false` reads the cache only: the drawer chrome, the pin popover, the duplicate check. */
  enabled?: boolean
}

/**
 * Every screen that OBSERVES the feed reads it here, so the locale in its key has one source.
 * A reader pairing the contract with a locale of its own is how the divergent key
 * `docs/rules/data-layer.md` warns about would get built: a cache-only read under it misses in
 * silence, with every check still green.
 *
 * The two imperative readers keep the factory, since `getQueryData` observes nothing:
 * `DrawerStack` and `SearchField`.
 */
export const useFeed = (options?: FeedReadOptions) => {
  const locale = useServedLocale()

  return useQuery({ ...geojsonQuery(locale), ...options })
}
