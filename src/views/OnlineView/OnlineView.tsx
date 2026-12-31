import { useSuspenseQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { DrawerBody } from '@/components/atoms/Drawer'
import { ActiveFilterChips, EventCard } from '@/components/molecules'
import { FallbackAlert } from '@/components/organisms'
import { regionQuery } from '@/config/api'
import { useEventFilters } from '@/hooks/use-filters'
import { useLocale } from '@/hooks/use-locale'
import { useServedLocale } from '@/hooks/use-served-locale'
import { useMapController } from '@/hooks/use-map-controller'
import {
  childRoute,
  filteredCalendarPath,
  hasActiveFilters,
  matchesFilters,
  todayISO,
} from '@/lib/shape'
import { NavHeader } from '@/views/nav'
import { pageHeader } from '@/views/nav-names'
import { CalendarButton, EmptyEventList, useFrameOnTop, useFrameableRegion } from '@/views/shared'
import { ListClamp } from '@/views/ListClamp'

/**
 * A region's online classes as a flat list, at route `<region-path>/online`, reached from the
 * region's "Online classes" card. The placeless online events roll up here, so the region page's
 * list stays a clean set of places.
 *
 * It reuses the parent region's cached data (`['region', slug, locale]`), and frames the map to
 * the nearest region it can frame, since online events have no location. `path` is this drawer's
 * own route, so each event nests under it and dismissing an event returns here.
 */
export function OnlineView({
  regionSlug,
  path,
}: {
  /** The slug of the region whose route this is, the segment before `/online`. */
  regionSlug: string
  /** This drawer's own route, `<region-path>/online`, which the events under it nest beneath. */
  path: string
}) {
  const { t } = useTranslation()
  const { countryName } = useLocale()
  const locale = useServedLocale()
  const { frameRegion } = useMapController()

  const filters = useEventFilters()
  const { data: region } = useSuspenseQuery(regionQuery(regionSlug, locale))
  // Not `region` itself: a region whose only classes are online has no bounds, so framing it
  // moves nothing — exactly the region this drawer lists. The camera climbs to the nearest
  // ancestor it can frame; the list still renders `region`.
  const framed = useFrameableRegion(regionSlug)
  const calendarPath = filteredCalendarPath({
    ...filters,
    format: 'online',
    region: regionSlug || null,
  })

  // Frame it only when this drawer is the session entry point, meaning a fresh deep link.
  // Opening it in-session leaves the camera where it is. Online events have no location of
  // their own, so there is nothing to move the camera to.
  useFrameOnTop(
    ({ isEntry }) => {
      if (isEntry && framed) frameRegion(framed)
    },
    [framed, frameRegion],
  )

  // The roll-up's title, naming its region, from the rule its loading chrome reads too. Inline, the
  // page heading says the same, so it gives way there (`place`).
  const { title } = pageHeader('online', {
    t,
    place: region,
    countryName,
  })

  // Stable card identities. A fresh spread per render would defeat the per-card
  // useEventDisplay memo, because each card would re-run the resolver every render. Every class
  // here is already under the region, so the answers are the only cut.
  const events = useMemo(() => {
    const today = todayISO()

    return region.onlineEvents
      .filter((event) => matchesFilters(event, filters, today))
      .map((event) => ({ ...event, path: childRoute(path, event.id) }))
  }, [region.onlineEvents, filters, path])

  return (
    <>
      <NavHeader place actions={<CalendarButton inlineOnly to={calendarPath} />} title={title} />
      <DrawerBody fitSheet>
        <ActiveFilterChips />
        {events.length === 0 && hasActiveFilters(filters) ? (
          <FallbackAlert kind="no-match" />
        ) : events.length === 0 ? (
          <EmptyEventList />
        ) : (
          <ListClamp>
            {events.map((event) => (
              <EventCard key={event.id} event={event} listedUnder={region.id} />
            ))}
          </ListClamp>
        )}
      </DrawerBody>
    </>
  )
}
