import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useLocale } from './use-locale'

import { regionsQuery } from '@/config/api'
import { slugPlaceName } from '@/lib/shape'

/**
 * What the place a region slug names is CALLED, from the cache-once region tree and the
 * visitor's language. This is the one layer over `slugPlaceName`, for a surface that holds a
 * slug and no place: the applied-filter chips, the calendar's heading and the scope pill.
 *
 * A surface already holding the node calls `slugPlaceName` itself: it needs the node for a
 * route, a subtitle or a level anyway. `place-naming.test.ts` holds which ones.
 */
export function usePlaceName(slug: string | null | undefined): string | undefined {
  const { countryName } = useLocale()
  const { data: regions } = useQuery(regionsQuery())

  return useMemo(() => {
    if (!slug) return undefined

    return slugPlaceName(
      slug,
      regions?.find((node) => node.slug === slug),
      countryName,
    )
  }, [slug, regions, countryName])
}
