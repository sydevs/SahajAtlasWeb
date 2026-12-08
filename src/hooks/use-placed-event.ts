import type { PlaceAncestor } from '@/types'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { regionsQuery } from '@/config/api'
import { placeAncestry, regionIndexOf } from '@/lib/shape'

/**
 * The class with its region's ancestry, which names its state and country on the class page. Cache
 * only: the tree is read at mount, so this asks for nothing, and the page names the two once it
 * arrives. A list row's class carries its ancestry from the fetcher instead.
 */
export function usePlacedEvent<T extends { region?: { id: number } | null }>(
  event: T,
): T & { ancestry?: readonly PlaceAncestor[] } {
  const { data: regions } = useQuery({ ...regionsQuery(), enabled: false })

  return useMemo(
    () =>
      regions && event.region
        ? { ...event, ancestry: placeAncestry(regionIndexOf(regions), event.region.id) }
        : event,
    [event, regions],
  )
}
