import { useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'

import { EventsList } from './EventsList'
import { LoadMore } from './LoadMore'

import { ActiveFilterChips } from '@/components/molecules/ActiveFilterChips'
import { List } from '@/components/molecules/List'
import { ListItem } from '@/components/molecules/ListItem'
import { FallbackPanel } from '@/components/molecules/Fallbacks'
import { FilterNotice } from '@/components/organisms/FilterNotice'
import { useFilterScope } from '@/hooks/use-filter-counts'
import {
  DEFAULT_REVEAL,
  hasActiveFilters,
  hiddenInPerson,
  ignoringRegion,
  placeName,
  indexRegions,
  revealKey,
  revealRows,
  searchedPlaceName,
  sortEvents,
} from '@/lib/shape'
import { useCountrySite } from '@/hooks/use-country-site'
import { useEventFilters } from '@/hooks/use-filters'
import { useAddClassLink } from '@/hooks/use-add-class-link'
import { useLocale } from '@/hooks/use-locale'
import { useReveal } from '@/hooks/use-reveal'
import { useSearchCountry } from '@/hooks/use-search-country'
import { eventsQuery, regionsQuery } from '@/config/api'

export interface DynamicEventsListProps {
  latitude: number
  longitude: number
  /**
   * Whether latitude and longitude came from a geocoded search, rather than
   * the map center. Without a searched place, there is no meaningful distance
   * cut, so the results form one undivided list.
   */
  hasSearchCenter?: boolean
}

export function DynamicEventsList({
  latitude,
  longitude,
  hasSearchCenter = false,
}: DynamicEventsListProps) {
  // These are the active, applied filters. getEvents applies the shared
  // `matchesFilters` predicate. The map filters its pins and clusters with the
  // same filters, so the list and the map agree. The key includes the
  // filters, so applying a new set triggers a refetch. Filters are edited in
  // the filters' drawer or buttons, not here.
  const filters = useEventFilters()
  const addClass = useAddClassLink()
  const { locale, languageCode } = useLocale()

  // This query uses the shared `eventsQuery` factory, so the SearchView story
  // seeds the exact key this reads (see config/api). The key holds the
  // quantized center, the filters, and the locale. It deliberately omits the
  // order and the reveal count. Both are presentation concerns, re-applied
  // client-side below. A count in the key would trigger a refetch on every
  // press.
  const query = eventsQuery(latitude, longitude, filters, locale)
  const { data: events } = useSuspenseQuery(query)

  // The recommended order, memoized on the fetched reference and the language, so a language
  // switch is a cheap client-side reorder, never a refetch. It takes the base subtag, never the
  // resolved locale: an event's language is ISO 639-1 (#223).
  const sorted = useMemo(() => sortEvents(events, languageCode), [events, languageCode])

  // This tracks how much of the list is revealed. It is session state, keyed
  // by the result set, so it survives the drawer stack's remount-on-navigation:
  // opening an event and coming back keeps your place. It resets on a reload
  // and whenever the key changes — a new place, an edited filter, or a
  // language switch. `revealRows` splits the sorted set at the distance
  // boundary (tightened for events across a border from the searched
  // country), then slices to the count. Nothing here refetches. Every match
  // stays in memory. The key is the events query key itself. This way, the reveal's notion of "the same
  // search" cannot drift from the fetch's. The center quantization lives in
  // one place.
  const searchCountry = useSearchCountry()
  const { shown, showAll, pending, revealMore } = useReveal(revealKey(query.queryKey))

  // This is the searched place each card names in its distance line, read
  // ONCE here. A card that reads the URL directly subscribes the whole list
  // to every URL change — see the prop's note on `EventsList`. Typing never
  // writes `?q`, so this names the picked place, not half-typed text. The
  // precise reference point stays in each card's accessible label.
  const searchedPlace = searchedPlaceName(useSearchParams()[0].get('q'))
  const { rows, more, next, total, nearbyKm } = useMemo(
    () => revealRows(sorted, { shown, showAll, hasSearchCenter, searchCountry }),
    [sorted, shown, showAll, hasSearchCenter, searchCountry],
  )

  // Whether a reveal has happened — kept beside the count for the same reason, so
  // returning from an event doesn't drop the footer's running total while the list is
  // still showing 60 rows. `showAll` alone covers the all-distant first press, whose
  // count stays at one page.
  const revealed = shown > DEFAULT_REVEAL || showAll

  const scope = useFilterScope(filters)
  // The in-person classes around the searched place that the filters hide, by the same nearby
  // rule as the list. Without a searched place there is no area to speak of.
  const hidden = useMemo(
    () =>
      hasSearchCenter && scope && hasActiveFilters(ignoringRegion(filters))
        ? hiddenInPerson(scope, filters)
        : 0,
    [hasSearchCenter, scope, filters],
  )

  // The region the filter narrows to: each row leaves out it and the regions above it, as that
  // region's own page does. Cache-only, since `eventsQuery` has already read the tree.
  const { data: regions } = useQuery({ ...regionsQuery(), enabled: false })
  const listedUnder = useMemo(
    () =>
      filters.region && regions ? indexRegions(regions).bySlug.get(filters.region)?.id : undefined,
    [regions, filters.region],
  )

  const listRef = useRef<HTMLDivElement>(null)
  // The index of the first row a press reveals, parked for the effect below. A ref, not
  // state: it's written in an event handler and read once after the resulting commit,
  // so it must never itself cause a render.
  const focusFrom = useRef<number | null>(null)

  const reveal = (trigger: 'press' | 'auto') => {
    // `pending` guards a double reveal: the previous page is still rendering, so the
    // rows this would count from are already stale. This matters most for the
    // observer, which can fire again before the transition commits.
    if (!next || pending) return
    // Only a press parks a focus target. An auto-reveal is a scroll, not an
    // interaction: moving focus there would remove focus from whatever the
    // reader was on.
    if (trigger === 'press') focusFrom.current = rows.length
    revealMore(next)
  }

  // This keeps focus somewhere sensible after a reveal. While the button
  // survives a press, it keeps focus for free: it is the same DOM node, and
  // only its label changes. The one case to handle is the LAST press. That
  // press unmounts the button, and would otherwise drop focus to the
  // document body. So focus instead goes to the first newly revealed card.
  useEffect(() => {
    const index = focusFrom.current

    if (index === null) return
    focusFrom.current = null
    if (more !== null) return

    // `preventScroll` applies because the newly revealed rows open exactly
    // where the button was, already in view. If the browser also scrolled to
    // the focused card, it would move the list unexpectedly under a mouse
    // user who only pressed a button.
    listRef.current
      ?.querySelectorAll<HTMLElement>('[data-event-row]')
      [index]?.focus({ preventScroll: true })
  }, [rows.length, more])

  return (
    <>
      <ActiveFilterChips />
      <div ref={listRef}>
        {rows.length === 0 ? (
          <EmptyResults nearbyKm={more === 'farther' ? nearbyKm : undefined} />
        ) : (
          <EventsList
            events={rows}
            listedUnder={listedUnder}
            searchedPlace={searchedPlace}
            showDistance={hasSearchCenter}
          />
        )}
      </div>
      {rows.length > 0 && hidden > 0 && <FilterNotice count={hidden} kind="hidden" />}
      {/* At this point, nothing is left to offer and nothing has announced yet.
          But once a reveal HAS happened, the footer stays mounted. This way,
          the final press's announcement is not unmounted in the same commit
          as the button that triggered it. */}
      {(more !== null || revealed) && (
        <LoadMore
          announce={revealed}
          // This pages automatically as the reader reaches the foot of the list,
          // but ONLY within the segment on screen. Crossing into the distant
          // events is a decision ("Show distant events"), so it never happens
          // on a scroll. Once those events ARE showing, paging goes back to
          // being explicit, because from there the list runs to the other
          // side of the world.
          auto={more === 'more' && !showAll}
          loading={pending}
          more={more}
          shown={rows.length}
          total={total}
          onReveal={reveal}
        />
      )}
      {/* Under the list and under every empty state alike. A search names no place in the tree,
          so the flow opens with none and its address search starts unbiased (#147). */}
      <div data-sy-add-class>
        <List>
          <ListItem {...addClass} action icon={<Plus aria-hidden size={18} />} />
        </List>
      </div>
    </>
  )
}

// This renders when no events match. The three branches below appear in the
// order that best explains the empty list. The first two and the plain empty
// list use the same `FallbackPanel` that a dead link and a broken query also
// render — one component reading one policy table (issue #89). So this function
// only decides WHICH row to show:
//
//  1. The searched country lists NO programs at all. This row offers that
//     country's own national site (issue #82). It comes before the
//     distance-boundary row below, because `getEvents` returns every match
//     ranked by distance with no limit. So a program-less country's nearest
//     results usually sit a thousand km away, and the "no events within N km"
//     branch would fire for almost every such search, burying the one useful
//     next step. `useCountrySite` answers from the FULL feed. It stands down
//     while any filter is active, because an empty list under a filter is
//     explained by the filter — case 3 owns the "Clear filters" escape hatch
//     there. So this offer waits, rather than replacing that one.
//  2. Every match lies beyond the distance boundary. This row says so. The
//     "show events farther than N km" control below the list is how the user
//     reaches them. This is the one row that offers nothing else, because
//     that control is already the way out.
//  3. Otherwise, when filters are the reason, `FilterNotice` says so, with the one removal
//     that brings classes back and "Clear filters". Else this shows the plain "no events" line,
//     with the onward offer behind it.
//
// The country-site offer does NOT suppress the "show events farther" control
// below the list. The offer keeps the top of the empty state, and a second
// way out below it does not bury the first. This also keeps `useCountrySite`
// off the path a NON-empty list renders on — that hook scans the whole feed
// and rebuilds a region index.
//
// `hasSearchChrome` appears throughout, because SearchView's header already
// IS a geocoder. A second one under the sentence would look odd on the screen.
function EmptyResults({ nearbyKm }: { nearbyKm?: number }) {
  const { countryName } = useLocale()
  const filters = useEventFilters()
  const countrySite = useCountrySite()

  if (countrySite) {
    // The code is all this offer holds of the country, so `placeName` has no name to fall back
    // on and the raw code stands in for one it cannot resolve.
    const country =
      placeName({ countryCode: countrySite.countryCode }, countryName) ?? countrySite.countryCode

    return (
      <FallbackPanel
        hasSearchChrome
        align="start"
        kind="country-site"
        offer={{
          kind: 'country-site',
          path: countrySite.href,
          name: country,
          countryCode: countrySite.countryCode,
        }}
        values={{ country }}
      />
    )
  }

  if (nearbyKm !== undefined) {
    return (
      <FallbackPanel hasSearchChrome align="start" kind="no-nearby" values={{ km: nearbyKm }} />
    )
  }

  if (hasActiveFilters(filters)) return <FilterNotice kind="no-match" />

  return <FallbackPanel hasSearchChrome align="start" kind="empty" />
}
