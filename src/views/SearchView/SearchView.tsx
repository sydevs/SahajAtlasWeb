import { useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'

import { DrawerBody, DrawerHeader, DrawerToolbar } from '@/components/atoms/Drawer'
import { ListToolbar, ResetErrorBoundary } from '@/components/molecules'
import { DynamicEventsList } from '@/components/organisms'
import { useViewState } from '@/config/store'
import { useEventFilters } from '@/hooks/use-filters'
import { useMapController } from '@/hooks/use-map-controller'
import { filteredCalendarPath, listResetKey, parseBounds, parseCenter } from '@/lib/shape'
import { BackButton } from '@/views/nav'
import {
  CalendarButton,
  ExpandSheetButton,
  FilterButton,
  SearchField,
  useFrameOnTop,
} from '@/views/shared'
import { ErrorPanel } from '@/views/fallbacks'

/**
 * The distance-ranked results screen, at route `/search`: the geocoder header over the event list,
 * with the Filters and Sort toolbar in a band between them, outside the scroll container.
 *
 * It ranks events by distance from the geocoded place (`?center=lng,lat`), or, absent that, from a
 * one-time snapshot of the map centre, never the live viewport, so the list does not re-sort on
 * map pan. The distance query key stays quantized inside DynamicEventsList, which also applies the
 * active event filters; online events are included unless the format filter narrows them out.
 */
export function SearchView() {
  const [searchParams] = useSearchParams()
  const { frameSearch } = useMapController()

  const center = parseCenter(searchParams.get('center'))
  const bounds = parseBounds(searchParams.get('bbox'))

  // Snapshot the map centre once so ranking is stable while the user pans.
  const snapshot = useRef(useViewState.getState())
  const [longitude, latitude] = center ?? [snapshot.current.longitude, snapshot.current.latitude]

  // Only re-frame when the searched place changes — not on `?q` edits.
  useFrameOnTop(
    () => frameSearch({ bbox: bounds, center }),
    [frameSearch, searchParams.get('center'), searchParams.get('bbox')],
  )

  // What the list boundary below resets on — see `listResetKey`: everything that changes
  // WHAT is queried, minus `?q`.
  const resetKey = useMemo(() => listResetKey(searchParams), [searchParams])
  // The searched point is not a place: its calendar covers the filters' place, or the world.
  const calendarPath = filteredCalendarPath(useEventFilters())

  return (
    <>
      <DrawerHeader>
        <BackButton iconOnly />
        <SearchField />
        <ExpandSheetButton />
      </DrawerHeader>
      {/* Outside the body, so a long list scrolls UNDER the controls rather than
          carrying them away — the list pages as you scroll, so the one moment Filters
          and Sort matter most is the moment a body-mounted toolbar would be gone. */}
      <DrawerToolbar>
        <ListToolbar>
          <FilterButton />
          <CalendarButton inlineOnly to={calendarPath} />
        </ListToolbar>
      </DrawerToolbar>
      <DrawerBody fitSheet>
        {/* The list owns the `['events', …]` read. The geocoder above it does not. Keeping a
            failed list local means the search field stays live, so the escape from a failed
            search is to run a different one — the most useful thing on the screen. `resetKeys`
            is load-bearing. `listResetKey` explains why. */}
        <ResetErrorBoundary FallbackComponent={ErrorPanel} resetKeys={[resetKey]}>
          <DynamicEventsList
            hasSearchCenter={center !== undefined}
            latitude={latitude}
            longitude={longitude}
          />
        </ResetErrorBoundary>
      </DrawerBody>
    </>
  )
}
