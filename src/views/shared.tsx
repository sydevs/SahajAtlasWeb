import type { MapSearchProps } from '@/components/organisms/Mapbox/MapSearch'
import type { GeocodingFeature } from '@mapbox/search-js-core'
import type { DependencyList, ReactNode } from 'react'
import type { Event, Region } from '@/types'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useQueries, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { CalendarDays, ChevronRight, Funnel, MapPin, X } from 'lucide-react'
import clsx from 'clsx'

import { LanguageMenu } from '@/components/organisms/LanguageMenu'
import { Button, type ToolbarVariant, toolbarButton } from '@/components/atoms/Button'
import { useDrawerMode } from '@/components/atoms/Drawer'
import { Alert } from '@/components/atoms/Alert'
import { FallbackAlert, MapSearch, NearMeOption } from '@/components/organisms'
import {
  eventQuery,
  geojsonQuery,
  regionQuery,
  regionsQuery,
  searchedRegionRoute,
} from '@/config/api'
import { useApproxLocation, useCameraHistory } from '@/config/store'
import { useWidgetMode } from '@/config/mode'
import { useAtlasNavigate } from '@/hooks/use-atlas-navigate'
import { useEventFilters } from '@/hooks/use-filters'
import { useExpansion } from '@/hooks/use-expansion'
import { useFilterButtonsShown } from '@/hooks/use-filter-buttons'
import { useFiltersLabel } from '@/hooks/use-filter-labels'
import { InlineLead, InlineTools, useInlineLead, useInlineTools } from '@/hooks/use-inline-aside'
import { useFeed } from '@/hooks/use-feed'
import { useLocale } from '@/hooks/use-locale'
import { useRegions } from '@/hooks/use-regions'
import { useNearMe } from '@/hooks/use-near-me'
import { useLocateState } from '@/hooks/use-locator'
import { useMapController } from '@/hooks/use-map-controller'
import { useOnlinePlaces } from '@/hooks/use-online-places'
import { hasMapPoint } from '@/lib/camera'
import { geocodeBounds, geocodeCountryCode, geocodeRegionIds } from '@/lib/geocode'
import { atlasError } from '@/lib/report'
import { guessedPlace, locationLineHere, shouldShowGeolocationPrompt } from '@/lib/geolocation'
import {
  ancestorSlugs,
  atlasDepth,
  cameFrom,
  filtersFromParams,
  hasActivePlaceSearch,
  isCanonicalPath,
  isOnline,
  placeSearchPath,
  preserveSearchState,
  resolvePath,
  topViewKey,
  withQuery,
} from '@/lib/shape'

// The collapse/expand and dismiss control for the sheet, provided by DrawerStack.
// Views use it for Back and the sheet's expand button, so those act on the ONE
// persistent vaul sheet directly (a plain navigation), rather than opening or
// closing a drawer — which is what kept the sheet from sliding out and back in on
// every transition.
export type DrawerControl = {
  /**
   * Where `dismiss()` lands, as a route with its query, for Back to name. Unset at the root, and on
   * the view the host opened the widget on unless in-widget history leads back (`backStep`): there
   * `navigate(-1)` would take the HOST page back, so the chrome offers no dead control (issue #89).
   * Unset under the filter overlay too, whose X is the way out until it closes.
   */
  backTo?: string
  /** An overlay over a view still on screen: its header closes with an X instead of Back. */
  overlay?: boolean
  /** The phone sheet sits at its peek. Never true where the sheet cannot collapse. */
  collapsed: boolean
  toggle: () => void
  dismiss: () => void
  /** Closes the filters onto their results, and opens those as tall as the sheet goes. */
  showResults: () => void
}

/** A control with nowhere to go: the default outside DrawerStack, and the base for stand-ins. */
export const NO_DRAWER_CONTROL: DrawerControl = {
  collapsed: false,
  toggle: () => {},
  dismiss: () => {},
  showResults: () => {},
}

export const DrawerControlContext = createContext<DrawerControl>(NO_DRAWER_CONTROL)

export const useDrawerControl = () => useContext(DrawerControlContext)

export type DrawerTitleProps = {
  /** The drawer's visible heading. */
  title: ReactNode
  /** An optional muted line under it (region subtitle, event date, and similar). */
  subtitle?: ReactNode
  /**
   * A smaller standing note below the subtitle (for example, "All events are
   * free"). Distinct from `subtitle` in rank, not just size: the subtitle says
   * which thing this drawer is about, and the note is a fact that holds for the
   * whole list.
   */
  note?: ReactNode
  /**
   * Marks a title that names the place the inline embed's page heading already names. The
   * drawer's `inline` header slot is what hides it there.
   */
  place?: boolean
}

/**
 * The title block every drawer header opens with. This used to be copy-pasted
 * across five views, which let the weight drift (`font-bold` here versus the event
 * panel's `font-semibold`) and left all five as plain `<div>`s — so screen-reader
 * users had no heading to navigate the drawer content by. This renders a real
 * `<h2>`: the dialog itself is named by the sr-only Vaul.Title, so this is the
 * content heading below it, not a competing label.
 */
export function DrawerTitle({ title, subtitle, note, place = false }: DrawerTitleProps) {
  return (
    // A place's title with no line under it is marked whole, so an inline header band holding
    // nothing else gives way with it (`place-only-hidden`).
    <div className="min-w-0" data-sy-place={(place && !subtitle && !note) || undefined}>
      {/* Wraps rather than truncates: beside a header's icons a 20px name such as "North of
          England" runs out of room on a phone, and a cut place name is the one thing a
          visitor came to read. `break-words` reaches the one a wrap cannot fit either way. */}
      <h2 className="line-clamp-2 text-xl break-words" data-sy-place={place || undefined}>
        {title}
      </h2>
      {subtitle && <div className="truncate text-sm text-gray-11">{subtitle}</div>}
      {note && <div className="truncate text-xs text-gray-11">{note}</div>}
    </div>
  )
}

/**
 * The drawer header's icon controls (back, overlay close, calendar, search, filter) are all
 * the same Button preset, kept here as values, rather than as a wrapper component, so they
 * provably render identical chrome — the header reads as one set of buttons.
 *
 * Every control in this module also renders inside the loading and error chrome
 * (`views/fallbacks.tsx`), where a suspend would escape the boundary and blank the widget
 * instead of showing the failure — so none of them may suspend. `useTranslation()` cannot:
 * the English snapshot is bundled, and i18next initialises synchronously with no backend to
 * wait on (`config/i18n.ts`).
 */
export const HEADER_CONTROL = toolbarButton('header')

// On every header control, so whichever one ends the row takes it, whatever renders null after
// it. Its 20px icon sits centred in a 32px box (44px on a touch screen), so this pulls the box
// into the gutter until the icon lands on the panel edge, in the column of the rows' chevrons,
// with the tap area whole.
export const HEADER_EDGE = 'last:-me-1.5 pointer-coarse:last:-me-3'

/**
 * "Calendar" on a list: the calendar of what it lists (`to`). Where the list was opened from that
 * calendar, this steps back to it, so flipping between the two never piles up entries behind Back.
 *
 * Inline, it leads the toolbar above the map, or stays in the view's row where that toolbar is not
 * on screen. `inlineOnly` is for a list that offers it only in the inline embed: the search
 * results and the online classes. A place page offers it everywhere.
 */
export function CalendarButton({ to, inlineOnly = false }: { to: string; inlineOnly?: boolean }) {
  // Renders in the fallback chrome too, so it must not suspend (see `HEADER_CONTROL`).
  const { t } = useTranslation()
  const navigate = useAtlasNavigate()
  const location = useLocation()
  const { dismiss } = useDrawerControl()
  const toolbar = useInlineTools() !== null
  const inline = useDrawerMode() === 'inline'

  if (inlineOnly && !inline) return null

  const button = (
    <Button
      className="shrink-0"
      color="primary"
      icon={CalendarDays}
      size="sm"
      variant="flat"
      onClick={() => (cameFrom(location, to) ? dismiss() : navigate(to))}
    >
      {t('calendar.title')}
    </Button>
  )

  return toolbar ? <InlineTools>{button}</InlineTools> : button
}

// A sheet pulled down to its peek says how to raise it again. The handle does this too, but a
// thin handle is easy to miss, and a keyboard can't use it. Hidden where the sheet cannot
// collapse (a wide panel, or map-less) and while it is open.
export function ExpandSheetButton() {
  // Renders in the fallback chrome too, so it must not suspend (see `HEADER_CONTROL`).
  const { t } = useTranslation()
  const { collapsed, toggle } = useDrawerControl()

  if (!collapsed) return null

  return (
    <Button className="shrink-0" color="primary" size="sm" variant="flat" onClick={toggle}>
      {t('common.chrome.show_more')}
    </Button>
  )
}

/**
 * Whether the root view draws its header. Inline beside a map it would hold nothing: its title
 * gives way to the page heading, and the Filters button to the buttons above the map.
 */
export const useRootHeader = (): boolean => {
  const inline = useDrawerMode() === 'inline'
  const menusShown = useFilterButtonsShown()

  return !(inline && menusShown)
}

/**
 * "Close map" while the map is open over the host's page: in the map's corner, and in the header
 * of a view that covers the map whole, the full-width calendar, whose map controls hide under it.
 */
export function CloseMapButton({ variant }: { variant: ToolbarVariant }) {
  const { t } = useLocale()
  const { expanded, collapse } = useExpansion()

  if (!expanded) return null

  return (
    <Button
      data-sy-close-map
      {...toolbarButton(variant)}
      iconOnly
      className={variant === 'floating' ? undefined : 'icon:text-[16px]'}
      icon={X}
      onClick={collapse}
    >
      {t('countries.close_map')}
    </Button>
  )
}

// The event-filters trigger that opens the filter drawer by navigating to
// `<current>/filters` (root to `/filters`, `/search` to `/search/filters`),
// preserving the search query so closing returns to the same search. Two shapes
// over one nav plus count: the labeled ghost button for the list toolbar
// (SearchView), and — with `iconOnly` — an icon-only header control carrying the
// active count as a badge (CountriesView's header), so it reads as one set with
// the other header controls.
export function FilterButton({ iconOnly = false }: { iconOnly?: boolean }) {
  // Renders in the fallback chrome too, so it must not suspend (see `HEADER_CONTROL`).
  const navigate = useAtlasNavigate()
  const location = useLocation()
  const applied = useEventFilters()
  const { count, label } = useFiltersLabel(applied)

  const menusShown = useFilterButtonsShown()
  // Over a map the language sits in the toolbar or the map's corner (`CornerControls`); a
  // map-less embed's header is the one place left for it.
  const { hasMap } = useMapController()

  const to = `${location.pathname === '/' ? '' : location.pathname}/filters`
  const open = () => navigate({ pathname: to, search: location.search })

  // The filter buttons ask the same questions, so this one has nothing left to open.
  if (menusShown) return null

  const language = !hasMap && (
    <LanguageMenu className={iconOnly ? HEADER_EDGE : undefined} variant="header" />
  )

  if (iconOnly) {
    return (
      <>
        <span className={clsx('relative inline-flex shrink-0', HEADER_EDGE)}>
          <Button {...HEADER_CONTROL} iconOnly icon={Funnel} onClick={open}>
            {label}
          </Button>
          {count > 0 && (
            // Drawn from the attribute, not a text node: the button's name is "Filters (1)", and a
            // bare "1" on screen is visible text that name does not hold as a word (WCAG 2.5.3).
            <span
              aria-hidden
              className="pointer-events-none absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-9 px-1 text-xs leading-none font-semibold text-primary-foreground after:content-[attr(data-count)]"
              data-count={count}
            />
          )}
        </span>
        {language}
      </>
    )
  }

  return (
    <>
      <Button icon={Funnel} size="sm" variant="ghost" onClick={open}>
        {label}
      </Button>
      {language}
    </>
  )
}

// The geocoder search field in the CountriesView/SearchView headers. Selecting a place navigates
// to /search with the geocoded bbox and centre, which SearchView ranks events by distance from.
// What is typed stays in the field: the URL changes only when a place is picked. Half-typed text
// in `?q` renamed everything that reads it — "5.1 km from Prag" over London's classes.
/**
 * Where the place search stands, for the location line under it: the first screen (`'home'`),
 * or a place page's region.
 */
export type SearchNear = 'home' | Pick<Region, 'level' | 'countryCode' | 'center'>

/**
 * A place search's state: what is typed, the pick, and "Find my location" with its refusal note.
 * Apart from the field that draws it, so `SearchLead` can hold it above a field that remounts.
 */
function usePlaceSearch() {
  const { locale } = useLocale()
  const navigate = useAtlasNavigate()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  // A refused location's note, closed by its × or by a place picked in the field.
  const [failureClosed, setFailureClosed] = useState(false)
  const urlQuery = searchParams.get('q') ?? ''
  const [text, setText] = useState(urlQuery)

  // This follows a new `?q`. The field seeds from the URL once, in the state initializer above, but
  // a pick writes a new place name, the geolocate control names the place it found AFTER navigating,
  // and `placeSearchPath` clears `?q` on every re-search — none of which remounts this component, so
  // the field would keep showing a place the results are no longer about. Typing never writes `?q`.
  useEffect(() => {
    setText(urlQuery)
  }, [urlQuery])

  const handleSelect = useCallback(
    (value: GeocodingFeature) => {
      setFailureClosed(true)

      const kept = preserveSearchState(searchParams)
      const ids = geocodeRegionIds(value)
      const region = searchedRegionRoute(
        queryClient.getQueryData(regionsQuery(locale).queryKey),
        queryClient.getQueryData(geojsonQuery(locale).queryKey),
        ids,
        filtersFromParams(kept),
      )

      if (region && !isCanonicalPath(pathname, region.route)) {
        navigate(withQuery(region.route, kept))

        return
      }

      // Picking the place whose page this already is stays put, rather than stacking the page on
      // itself. A pick that only CLIMBED to this page asked for somewhere narrower, so it falls
      // through to the search on that point rather than answering with nothing.
      if (region && region.id === ids[0]) return

      navigate(
        // `placeSearchPath` carries the active filters across and
        // resets the searched location — one builder shared with the IP
        // suggestion and the geolocate control, so none of the three can
        // forget half of it.
        placeSearchPath(searchParams, {
          q: value.properties.full_address ?? '',
          center: [value.properties.coordinates.longitude, value.properties.coordinates.latitude],
          bbox: geocodeBounds(value),
          // The country the place sits in, so an empty result set can offer
          // that country's own site (issue #82). Present for a country-level
          // result and for a town within one. It is absent for an ocean or a
          // country-less feature.
          countryCode: geocodeCountryCode(value),
        }),
      )
    },
    [navigate, pathname, queryClient, searchParams, locale],
  )

  // A map-less embed promises no Mapbox calls, so there it searches the coordinates unnamed.
  const { hasMap } = useWidgetMode()
  const nearMe = useNearMe({
    naming: hasMap,
    onPlace: (place) => navigate(placeSearchPath(searchParams, place)),
  })

  const locating = nearMe.status === 'locating'
  const failed = nearMe.status === 'failed' && !failureClosed

  return {
    text,
    setText,
    handleSelect,
    locating,
    failed,
    locate: () => {
      setFailureClosed(false)
      nearMe.locate()
    },
    closeFailure: () => setFailureClosed(true),
  }
}

type PlaceSearch = ReturnType<typeof usePlaceSearch>

const PlaceSearchContext = createContext<PlaceSearch | null>(null)

/**
 * The bands a view leads its list with where its route holds a place search, ahead of the inline
 * embed's map where that is their place (`InlineLead`). It holds the search's state above the
 * remount a change of layout costs them there: only the field's focus and its open suggestions
 * are lost.
 */
export function SearchLead({ children }: { children: ReactNode }) {
  const ahead = useInlineLead() !== null

  return (
    <PlaceSearchContext.Provider value={usePlaceSearch()}>
      {ahead ? <InlineLead>{children}</InlineLead> : children}
    </PlaceSearchContext.Provider>
  )
}

type SearchFieldProps = Pick<MapSearchProps, 'label' | 'within'>

/** The place search under a `SearchLead`, or alone on an empty page with its own state. */
export function SearchField(props: SearchFieldProps = {}) {
  const held = useContext(PlaceSearchContext)

  return held ? <PlaceSearchField search={held} {...props} /> : <OwnSearchField {...props} />
}

function OwnSearchField(props: SearchFieldProps) {
  return <PlaceSearchField search={usePlaceSearch()} {...props} />
}

function PlaceSearchField({ search, label, within }: SearchFieldProps & { search: PlaceSearch }) {
  const { t } = useTranslation()
  // The empty field's offer. While a refusal's note shows, the note answers instead.
  const nearMeOffer = search.failed ? undefined : (
    <NearMeOption locating={search.locating} onLocate={search.locate} />
  )

  // A `search` landmark, named from the widget's own translations. The widget as a whole is one
  // `region` on the host's page (`Widget.tsx`), and each drawer is a named dialog, so this is what
  // lets a screen-reader viewer tell the place search from the results under it and from the
  // Filters dialog beside it (#432). The name is the field's, not the view's, which is Search.
  return (
    <div className="min-w-0 flex-1">
      <div aria-label={t('search.chrome.title')} role="search">
        <MapSearch
          label={label}
          value={search.text}
          whenEmpty={nearMeOffer}
          within={within}
          onChange={search.setText}
          onSelect={search.handleSelect}
        />
      </div>
      {search.failed && (
        <Alert
          className="mt-1.5"
          color="neutral"
          description={t('countries.location_failed')}
          onClose={search.closeFailure}
        />
      )}
    </div>
  )
}

// Context handed to a top view's frame callback. `isEntry` is true when the view
// is the session entry point (a fresh deep link or structural climb — depth 0),
// rather than an in-session push. A placeless view (OnlineView) frames its parent
// only then, so it never needs to re-derive history-awareness itself.
export type FrameContext = { isEntry: boolean }

// Only the top (active) view is rendered, so each view frames the map for its level
// unconditionally on mount, and when
// its inputs change. This is centralized, so the call sites are one line and their
// deps arrays stay honest: `deps` is spread into the effect's own array, so a
// per-view length is fine (it is fixed for any given call site across renders).
export function useFrameOnTop(frame: (ctx: FrameContext) => void, deps: DependencyList) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const { hasMap, restore } = useMapController()
  // Which view the base drawer is showing NOW, checked against the one this hook
  // belongs to. This is a ref, because the latter is this view's identity, fixed
  // for its lifetime — recomputing it would only ever compare the live value
  // with itself.
  const activeView = topViewKey(location.pathname, hasMap)
  const ownView = useRef(activeView)

  useEffect(() => {
    // An EXITING view does not own the camera. DrawerStack keeps it mounted for its 150ms exit and
    // router context still reaches it, so a view whose deps come from the URL re-renders under the
    // NEXT route and re-runs this effect for a level it no longer shows — which is how tapping a
    // pin from a search used to reset the camera to the world before the event framed.

    // Not a `location.pathname` comparison, and not "did the location change": a re-search moves
    // `?center` and legitimately re-frames the SAME view (`topViewKey`).
    if (activeView !== ownView.current) return

    // On a POP back to a remembered entry, this restores the camera the visitor left rather than
    // re-deriving the framing, so closing an event returns to the prior viewport. Otherwise — a
    // PUSH, or a fresh deep link with no snapshot — it frames normally, telling the view whether it
    // is the session entry point. `deps` is the caller's own list; everything else stays stable.
    const snapshot =
      navigationType === 'POP' ? useCameraHistory.getState().read(location.key) : undefined

    if (hasMap && snapshot) restore(snapshot)
    else frame({ isEntry: atlasDepth(location) === 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller's `deps` alone decide when a view re-frames, and `frame` is a fresh closure each render
  }, [...deps])
}

/**
 * The region a view should frame: the nearest one at or above `regionSlug` that `frameRegion` can
 * actually move the camera to. Undefined for no slug, `map=false`, or reads in flight.
 *
 * ⚠ The climb is not defensive. A region's `bounds` are the bounds of the LOCATED events under it
 * (`boundsUnder` drops placeless points), so a city whose only classes are online has none, and
 * `frameRegion` moves nothing for it — the very city an online class most often sits in. `center`
 * is derived from `bounds`, so one test covers a venue too.
 *
 * It resolves a region and frames nothing: each caller keeps its own `useFrameOnTop`, because that
 * hook also owns the POP restore, and a second instance in one view would restore twice.
 */
export function useFrameableRegion(regionSlug: string | undefined): Region | undefined {
  const { hasMap } = useMapController()
  const { locale } = useLocale()
  const enabled = hasMap && regionSlug != null
  // Not a suspense read: the drawer must not wait on a fetch only the camera needs. The
  // `['region', slug, locale]` key is shared with RegionView, so this is usually a cache hit.
  const { data: own } = useQuery({ ...regionQuery(regionSlug ?? '', locale), enabled })
  // Only an unframeable region pays for the ancestry, so the common case stays one read.
  const climbing = enabled && own != null && own.bounds == null
  const { data: regions } = useRegions({ enabled: climbing })
  const ancestors = useMemo(
    () => (climbing && regionSlug ? ancestorSlugs(regions ?? [], regionSlug).slice(1) : []),
    [climbing, regionSlug, regions],
  )
  const climbed = useQueries({ queries: ancestors.map((slug) => regionQuery(slug, locale)) })

  if (own?.bounds) return own

  return climbed.find((result) => result.data?.bounds)?.data
}

/**
 * Frames an event-level view (the event, its register drawer) on the map.
 *
 * A class with a point frames it through `frameEvent`, and so does an online class standing at its
 * place (`useOnlinePlaces`), by the same rule. An online class waits for the feed and the tree that
 * place comes from, so a deep link frames once, and stops waiting if either fails. One with nothing to frame — no stored point, or no
 * place for an online class — frames its region instead, only as the session entry point, like
 * `OnlineView`: opening it in-session leaves the camera where the visitor already is.
 */
export function useFrameEventOnTop(event: Event) {
  const { hasMap, frameEvent, frameRegion } = useMapController()
  const online = isOnline(event)
  const places = useOnlinePlaces()
  const place = online ? places?.get(event.id) : undefined
  const located = online ? Boolean(place) : hasMapPoint(event)
  const waiting = online && hasMap && places === undefined
  const region = useFrameableRegion(located || waiting ? undefined : event.region?.slug)

  useFrameOnTop(
    ({ isEntry }) => {
      if (located) frameEvent(event, { isEntry })
      else if (isEntry && region) frameRegion(region, { focus: false })
    },
    [event, located, place, region, frameEvent, frameRegion],
  )
}

// RegistrationView resolves an event from its route path, and suspense-fetches it. This lives
// here, so the resolvePath-plus-queryKey convention stays in one place.
// EventView, one level up in the stack, already fetches the same event. TanStack Query's
// `['event', id, locale]` cache serves this call from that fetch, not a fresh network round
// trip. `resolveStack` derives `eventPath` from the raw preceding URL segment, without checking
// that it is actually an event. A hand-typed `/india/register` would otherwise reach here as a
// region path. So this bails out before firing a request for a non-existent `NaN` id. The
// nearest ErrorBoundary (DrawerErrorFallback) renders the not-found state instead.
export function useEventFromPath(eventPath: string) {
  const { locale } = useLocale()
  const resolved = resolvePath(eventPath)

  if (resolved?.kind !== 'event') {
    throw atlasError('not-found', `Not an event: ${eventPath}`)
  }

  return useSuspenseQuery(eventQuery(resolved.id, locale))
}

/**
 * The "no events" state for the region/online drawers when their list comes back empty: a region
 * whose events have all ended, or an online roll-up reached by a hand-typed URL.
 *
 * This is the SAME component a dead link renders, on the `empty` row of the same table (issue #89),
 * so it gets the same way out: the nearest ancestor that does list classes, then a field to name
 * somewhere else. The ladder reads the URL's ancestry, so a 0-event Antwerpen offers Belgium
 * rather than offering itself back.
 *
 * Search keeps its own filter-aware empty states (DynamicEventsList's EmptyResults), rendered
 * through this same panel.
 */
export function EmptyEventList() {
  // Renders in the fallback chrome too, so it must not suspend (see `HEADER_CONTROL`).
  const { t } = useTranslation()

  return (
    <FallbackAlert kind="empty">
      {/* `label` is the field's accessible name AND its placeholder, so it does the whole
          job of prompting here, where the field stands alone in an empty page. */}
      <SearchField label={t('errors.page.search_label')} />
    </FallbackAlert>
  )
}

/**
 * The guessed town under the place search ("Classes near Prague ›"), for a visitor who has not
 * searched yet. A band of its own after the field's, so only the field sticks inline
 * (`sticky-search`) and this scrolls away with the list. The field's "Find my location" offer
 * covers it while open (`globals.css`). Its × removes a wrong guess for the visit. Framed as a guess, never "your
 * location", and asks the browser for nothing: the field's own button does that.
 *
 * Shown only where it helps: the first screen, and another country's page. Never a region, a
 * city or the visitor's own country, never during a place search, nor where nothing is within
 * reach of the guess (`shouldShowGeolocationPrompt`).
 */
export function LocationLine({ near }: { near: SearchNear }) {
  const { t } = useTranslation()
  const navigate = useAtlasNavigate()
  const [searchParams] = useSearchParams()
  const { countryName } = useLocale()
  const guess = useApproxLocation((s) => (s.dismissed ? undefined : s.location?.place))
  const countryCode = useApproxLocation((s) => s.location?.countryCode)
  const dismiss = useApproxLocation((s) => s.dismiss)
  const { data: geojson } = useFeed()
  // While the field's button is finding the visitor, the guess would be a second answer.
  const { phase } = useLocateState()
  const regionCenter = near === 'home' ? undefined : near.center
  const offer =
    locationLineHere(near, countryCode) &&
    guess &&
    phase !== 'locating' &&
    shouldShowGeolocationPrompt({
      guess: guess.center,
      dismissed: false,
      activeSearch: hasActivePlaceSearch(searchParams),
      geojson,
      regionCenter,
    })
      ? guess
      : null

  if (!offer) return null

  // The searched-country marker SearchField writes, so a guess in a program-less country gets
  // the country-site offer too.
  const accept = () =>
    navigate(placeSearchPath(searchParams, guessedPlace(offer, countryCode, countryName)))

  return (
    // The field's band's width and gutter (`DrawerToolbar field`).
    <div
      data-location-line
      className="mx-auto w-full max-w-[var(--sy-content-max,512px)] shrink-0 px-gutter pb-2"
    >
      {/* Polite, since nobody asked for it. */}
      <Alert className="gap-2.5 icon:text-[18px]" color="secondary" icon={MapPin} onClose={dismiss}>
        <button
          data-vaul-no-drag
          className="touch-target relative flex w-full items-center gap-1 text-start text-sm font-medium focus-ring hover:underline"
          type="button"
          onClick={accept}
        >
          <span className="truncate">{t('countries.near_city', { city: offer.city })}</span>
          <ChevronRight aria-hidden className="shrink-0 rtl:-scale-x-100" size={16} />
        </button>
      </Alert>
    </div>
  )
}
