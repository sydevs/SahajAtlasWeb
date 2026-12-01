import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useLocale } from './use-locale'

import { regionsQuery } from '@/config/api'
import { slugPlaceName } from '@/lib/shape'

/**
 * What the place a region slug names is CALLED, from the cache-once region tree and the
 * visitor's language. This is the one layer over `slugPlaceName`, for a surface that holds a
 * slug and no place: the applied-filter chips, the Where button, the scope pill, the calendar's
 * title.
 *
 * A surface already holding a tree node calls the rule directly instead — the Back button, the
 * loading chrome, the recovery offer. Not because of how they read the tree, but because none of
 * them wants only a name: each needs the node for a route, a subtitle or a level, so a name-only
 * hook could not serve them whatever it read.
 */
export function usePlaceName(slug: string | null | undefined): string | undefined {
  const { regionNames } = useLocale()
  const { data: regions } = useQuery(regionsQuery())

  return useMemo(() => {
    if (!slug) return undefined

    return slugPlaceName(
      slug,
      regions?.find((node) => node.slug === slug),
      (code) => regionNames.of(code),
    )
  }, [slug, regions, regionNames])
}
