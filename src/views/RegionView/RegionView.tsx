import { useSuspenseQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'

import { Alert } from '@/components/atoms/Alert'
import { DrawerBody, DrawerToolbar } from '@/components/atoms/Drawer'
import {
  ActiveFilterChips,
  EventListItem,
  FallbackPanel,
  List,
  ListItem,
} from '@/components/molecules'
import { FilterNotice } from '@/components/organisms'
import { regionQuery } from '@/config/api'
import { useEventFilters, useFilterSearch } from '@/hooks/use-filters'
import { Link } from '@/components/atoms/Link'
import { useAddClassLink } from '@/hooks/use-add-class-link'
import { useLocale } from '@/hooks/use-locale'
import { useMapController } from '@/hooks/use-map-controller'
import { usePostEventFeedback } from '@/hooks/use-post-event-feedback'
import { usePrefetchEvents } from '@/hooks/use-prefetch-event'
import { useWidgetMode } from '@/config/mode'
import {
  childRoute,
  climbDestination,
  hasActiveFilters,
  loneClassExit,
  resolveStack,
  searchPath,
} from '@/lib/shape'
import { validateWebUrl } from '@/lib/url'
import { NavHeader } from '@/views/nav'
import { pageHeader } from '@/views/nav-names'
import {
  CalendarButton,
  FilterButton,
  SearchField,
  useFrameOnTop,
  useFrameableRegion,
} from '@/views/shared'

// A region at any level, at route `<region-path>`. It shows child-region cards, then this
// region's own located events, in ONE mixed list. A city can hold both venue and centre
// sub-regions, and free-floating events — an event pinned to the city rather than to a venue —
// and both show together. A region whose online events roll up leads with an "Online classes"
// card, which opens its own `<region-path>/online` drawer and keeps those placeless classes
// out of the list. A region without that card lists its online events inline, after the
// located ones. This view frames the map to the region's bounds when it is the top of the
// stack. There is no canonicalization redirect. The URL stays where the user navigated. The
// canonical tag is standalone-only.
export function RegionView({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const location = useLocation()
  const { countryName, locale } = useLocale()
  const { standalone } = useWidgetMode()
  const { frameRegion } = useMapController()
  // A reader redirected here by the post-event email said the class did NOT take place (#164).
  // Only `denied` lands on a region page — `confirmed` goes to the event's own — so a stray
  // `confirmed` renders nothing here, while the hook still takes the parameter out of the URL.
  const { answer: feedback, dismiss: dismissFeedback } = usePostEventFeedback()

  // A shared link can carry filters (`/gb?days=2`). The map already applies them to its pins, so
  // the list, the counts and the links one level down must too, or the two disagree.
  const filters = useEventFilters()
  const filterSearch = useFilterSearch()
  const { data: region } = useSuspenseQuery(regionQuery(slug, locale, filters))
  const addClass = useAddClassLink({ slug, path: region.path })

  // A place with one class opens it: a list of one is an extra tap. Only while this view is the
  // page the URL names — DrawerStack keeps an exiting view mounted under the new one, and router
  // context reaches it — and not while it answers the post-event email, whose acknowledgement is
  // this page's. Reached by climbing out of that class, it climbs on, as Back already said it
  // would; reached by a step back from the class, it shows its page.
  const top = resolveStack(location.pathname).at(-1)
  const lone =
    feedback || top?.kind !== 'region' || top.slug !== slug ? undefined : region.singleEventPath
  const exit = lone ? loneClassExit(location, lone) : undefined
  const redirect =
    !lone || exit === 'back'
      ? undefined
      : exit === 'climbed'
        ? { to: climbDestination(location.pathname), state: { climbedFrom: location.pathname } }
        : { to: lone, state: location.state }

  // A region whose only classes are online has no bounds, so framing it moves nothing and leaves
  // the camera wherever the visitor came from. The climb hands back the nearest ancestor that can
  // be fitted, and `region` itself when there is none — which still clears the boundary and the
  // pin the previous view drew.
  const framed = useFrameableRegion(slug)

  // The page it redirects to frames the map itself, so framing this one too flew the camera twice.
  useFrameOnTop(() => {
    if (!redirect) frameRegion(framed ?? region)
  }, [framed, region, frameRegion, Boolean(redirect)])

  // The same rule the loading chrome reads, so the header it stands in for arrives unchanged.
  const { title: header, subtitle: ownLine } = pageHeader('region', {
    t,
    place: region,
    countryName,
  })
  const canonicalUrl = validateWebUrl(region.webUrl)
  // A region with sub-region cards surfaces its online roll-up behind a dedicated "Online
  // Classes" card. A region without sub-regions lists its online events inline.
  const showOnlineCard = region.subregions.length > 0 && region.onlineEvents.length > 0

  // Warm the first few events actually rendered as cards, on idle, so opening one is a cache
  // hit even on touch — there is no hover to trigger the per-card prefetch. Online events
  // behind the "Online classes" roll-up card are not tappable from here, so this excludes
  // them. Only the inline online list, shown when there is no roll-up card, gets warmed.
  usePrefetchEvents(
    [...region.events, ...(showOnlineCard ? [] : region.onlineEvents)].map((event) => event.id),
  )
  // Whether this view actually shows event cards (vs. only child-region cards).
  const hasEventList =
    region.events.length > 0 || (!showOnlineCard && region.onlineEvents.length > 0)
  // Nothing to list at all — no child cards and no event cards. `showOnlineCard` needs
  // sub-regions, so with none, `hasEventList` already covers the online roll-up.
  // `getRegion` used to 404 a 0-event region into the error boundary. It resolves now, because
  // no button on an error page could help here (issue #89). So the drawer says so plainly,
  // instead of rendering an empty <List>.
  const isEmpty = region.subregions.length === 0 && !hasEventList
  // "All events are free" is the subtitle FALLBACK. It states this once per list — no Free
  // chip repeats on cards — but only where events are actually listed. A city's own subtitle
  // takes the slot when present. The place rows dropped that same field because a row
  // annotated one child while the reader was still choosing a region. Here they have arrived
  // at the place it names; the loading chrome draws the same line, off `pageHeader` (#494).
  const subheader = ownLine ?? (hasEventList ? t('common.chrome.all_classes_free') : undefined)

  if (redirect) return <Navigate replace state={redirect.state} to={redirect.to} />

  return (
    <>
      {standalone && canonicalUrl && (
        <Helmet>
          <link href={canonicalUrl} rel="canonical" />
          <meta content={canonicalUrl} property="og:url" />
        </Helmet>
      )}
      {/* The calendar and the filters both open pre-scoped to this region. */}
      <NavHeader
        actions={
          <>
            <CalendarButton regionSlug={region.slug} />
            <FilterButton iconOnly />
          </>
        }
        subtitle={subheader}
        title={header}
      />
      {/* A field, not an icon, so a visitor who landed in the wrong place can search again from
          here. */}
      <DrawerToolbar field>
        {/* A place page's own search, with the location line its region allows. Not while
            the acknowledgement is up: two prompts are more than the screen can carry. */}
        <SearchField near={feedback ? undefined : region} />
      </DrawerToolbar>
      <DrawerBody>
        <ActiveFilterChips />
        {/* Above the region's own content, which IS the "other classes near them" the
            acknowledgement hands off to. So the banner carries no onward link of its own.
            This stays neutral and unticked. A tick would read as "yes, it's gone", and one
            report is not a verdict — the listing only comes down at five denials, with a
            Wilson upper bound below 0.5. */}
        {feedback === 'denied' && (
          <Alert
            className="mx-gutter mb-4"
            closeLabel={t('common.chrome.close')}
            color="neutral"
            description={
              // Normally the onward step is the list directly below. So the banner names it,
              // instead of linking to the page the reader is already on — `below` joins onto
              // `body` as one paragraph, the way the copy was written. A region with nothing
              // left to list is the exception. The fifth denial unpublishes the event, so this
              // case is reachable, and there that clause would stand as a claim above an empty
              // state. So it becomes a real link into the search instead. The joining space
              // belongs to the clause, not to the body. The link is a block, and wants no
              // leading space.
              <>
                {t('common.feedback.denied_body')}
                {isEmpty ? (
                  <Link className="mt-1 block underline" href={searchPath()}>
                    {t('common.chrome.see_nearby')}
                  </Link>
                ) : (
                  ` ${t('common.feedback.below')}`
                )}
              </>
            }
            role="status"
            size="sm"
            title={t('common.feedback.denied_title')}
            onClose={dismissFeedback}
          />
        )}
        {isEmpty ? (
          hasActiveFilters(filters) ? (
            <FilterNotice kind="no-match" />
          ) : (
            <FallbackPanel hasSearchChrome align="start" kind="empty" />
          )
        ) : (
          <List>
            {/* On a region with sub-regions, the online roll-up opens in its own drawer
                via this card, keeping the placeless classes out of the mixed list below.
                No icon: no other row here has one, so every label starts on one edge. */}
            {showOnlineCard && (
              <ListItem
                count={region.onlineEvents.length}
                href={`${childRoute(region.path, 'online')}${filterSearch}`}
                label={t('online.title')}
              />
            )}
            {/* Sub-regions (venues/centres, child areas) then this region's own located
                events, in one list. Region ids and event ids come from independent
                sequences, so namespace the keys. A place row is its name and count only:
                its SahajCloud subtitle (Eastbourne's "Learn to Meditate") advertised a
                course to someone only choosing the right part of the country. */}
            {region.subregions.map((child) => (
              <ListItem
                key={`region-${child.id}`}
                count={child.eventCount}
                href={`${child.singleEventPath ?? child.path}${filterSearch}`}
                label={child.name}
              />
            ))}
            {region.events.map((event) => (
              <EventListItem key={`event-${event.id}`} event={event} />
            ))}
            {/* A region without an online roll-up card lists its online events inline,
                after the located ones. */}
            {!showOnlineCard &&
              region.onlineEvents.map((event) => (
                <EventListItem key={`online-${event.id}`} event={event} />
              ))}
          </List>
        )}
        {/* A place opens the flow over itself, so its address search starts near it (#147). */}
        <div data-sy-add-class>
          <List>
            <ListItem {...addClass} action icon={<Plus aria-hidden size={18} />} />
          </List>
        </div>
      </DrawerBody>
    </>
  )
}
