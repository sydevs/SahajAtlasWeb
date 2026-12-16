import type { ReactNode } from 'react'

import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'

export type SeedSearchParamsProps = {
  /** The params to seed. Pass a STABLE value: module-level, or `useMemo`d per case. */
  params: URLSearchParams
  children: ReactNode
}

// Seeds URL search params, the filters' source of truth, onto the decorator's OWN router —
// nesting a second <Router> throws in react-router. Filter-driven stories (ActiveFilterChips,
// CalendarView) use it to preview the applied-filter state.
//
// It seeds each `params` value ONCE, tracked by a ref, which the deps alone cannot express:
// react-router rebuilds `setSearchParams` on every location change, so a write the story itself
// makes would re-run the effect and seed the original query back over it, leaving the story
// looking right and dead to every control in it.
export function SeedSearchParams({ params, children }: SeedSearchParamsProps) {
  const [, setSearchParams] = useSearchParams()
  const seeded = useRef<URLSearchParams | null>(null)

  useEffect(() => {
    // This compares by identity. So switching the Ladle control to another
    // case, a fresh params object, re-seeds. The story's own writes do not.
    if (seeded.current === params) return
    seeded.current = params
    setSearchParams(params, { replace: true })
  }, [params, setSearchParams])

  return <>{children}</>
}
