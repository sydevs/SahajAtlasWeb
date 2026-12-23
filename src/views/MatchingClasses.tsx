import { useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'

import { ResetErrorBoundary } from '@/components/molecules'
import { DynamicEventsList } from '@/components/organisms'
import { useViewState } from '@/config/store'
import { listResetKey } from '@/lib/shape'
import { ErrorPanel } from '@/views/fallbacks'

export type MatchingClassesProps = {
  /** The point to rank from, `[lng, lat]`. Without one, the map's centre as the list opened. */
  near?: [number, number] | null
  /** Whether `near` is a searched place, which divides the list by distance. */
  searched?: boolean
  /** The place page listing them, whose add-a-class row opens over it. */
  place?: { slug: string; path: string }
}

/**
 * The classes the filters match, nearest first: the search's results, and what a place page or
 * the world list shows once a filter is answered. The map's centre is snapshotted once, never read
 * live, so the list does not re-sort as the map pans.
 */
export function MatchingClasses({ near, searched = false, place }: MatchingClassesProps) {
  const [searchParams] = useSearchParams()
  const snapshot = useRef(useViewState.getState())
  const [longitude, latitude] = near ?? [snapshot.current.longitude, snapshot.current.latitude]
  // What the boundary resets on — see `listResetKey`: everything that changes WHAT is queried.
  const resetKey = useMemo(() => listResetKey(searchParams), [searchParams])

  return (
    // A failed list stays local, so the search field above it stays live: the escape from a
    // failed list is to search again. `resetKeys` is load-bearing (`listResetKey`).
    <ResetErrorBoundary FallbackComponent={ErrorPanel} resetKeys={[resetKey]}>
      <DynamicEventsList
        hasSearchCenter={searched}
        latitude={latitude}
        longitude={longitude}
        place={place}
      />
    </ResetErrorBoundary>
  )
}
