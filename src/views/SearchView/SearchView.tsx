import { useSuspenseQuery } from '@tanstack/react-query'
import { Navigate, useLocation, useSearchParams } from 'react-router'

import { DrawerBody, DrawerHeader, DrawerToolbar } from '@/components/atoms/Drawer'
import { regionsQuery } from '@/config/api'
import { regionRoute } from '@/config/api/fetch'
import { useEventFilters } from '@/hooks/use-filters'
import { InlineLead } from '@/hooks/use-inline-aside'
import { useLocale } from '@/hooks/use-locale'
import { useMapController } from '@/hooks/use-map-controller'
import {
  filteredCalendarPath,
  parseBounds,
  parseCenter,
  preserveSearchState,
  withQuery,
} from '@/lib/shape'
import { MatchingClasses } from '@/views/MatchingClasses'
import { BackButton } from '@/views/nav'
import {
  CalendarButton,
  ExpandSheetButton,
  FilterButton,
  SearchField,
  useFrameOnTop,
} from '@/views/shared'

/**
 * The distance-ranked results screen, at route `/search`: the geocoder header over the event list,
 * with the Filters and Sort toolbar in a band between them, outside the scroll container.
 *
 * It ranks events by distance from the geocoded place (`?center=lng,lat`), or, absent that, from
 * the map's centre as it opened (`MatchingClasses`), with the active event filters applied —
 * online events included, unless the format filter narrows them out.
 */
export function SearchView() {
  const [searchParams] = useSearchParams()
  const center = parseCenter(searchParams.get('center'))
  const bounds = parseBounds(searchParams.get('bbox'))
  // A place's filtered classes are the place's own page, so an older link naming one here opens
  // it there, framing nothing on the way.
  const legacy = !center && searchParams.get('region') ? searchParams.get('region') : null
  const { frameSearch } = useMapController()

  // Only re-frame when the searched place changes — not on `?q` edits.
  useFrameOnTop(() => {
    if (!legacy) frameSearch({ bbox: bounds, center })
  }, [frameSearch, searchParams.get('center'), searchParams.get('bbox')])

  // The searched point is not a place: its calendar covers the filters' place, or the world.
  const calendarPath = filteredCalendarPath(useEventFilters())

  if (legacy) return <PlacePage slug={legacy} />

  return (
    <>
      <InlineLead>
        <DrawerHeader>
          <BackButton iconOnly />
          <SearchField />
          <ExpandSheetButton />
        </DrawerHeader>
        {/* Outside the body, so a long list scrolls UNDER the controls rather than
            carrying them away — the list pages as you scroll, so the one moment Filters
            and Sort matter most is the moment a body-mounted toolbar would be gone. */}
        <DrawerToolbar>
          <div className="flex items-center gap-2 px-[calc(var(--spacing-gutter)_-_12px)] py-1">
            <FilterButton />
            <CalendarButton inlineOnly to={calendarPath} />
          </div>
        </DrawerToolbar>
      </InlineLead>
      <DrawerBody fitSheet>
        <MatchingClasses near={center} searched={center !== undefined} />
      </DrawerBody>
    </>
  )
}

/**
 * Opens a place's own page with the other answers an older `/search?region=` link carried, or the
 * world list where the place is gone. Suspends on the tree, so the drawer's own loading and error
 * states stand in meanwhile.
 */
function PlacePage({ slug }: { slug: string }) {
  const location = useLocation()
  const { locale } = useLocale()
  const { data: regions } = useSuspenseQuery(regionsQuery(locale))
  const node = regions.find((region) => region.slug === slug)
  const rest = preserveSearchState(new URLSearchParams(location.search))

  return (
    <Navigate replace state={location.state} to={withQuery(node ? regionRoute(node) : '/', rest)} />
  )
}
