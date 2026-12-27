import { useMemo, useRef } from 'react'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Helmet } from 'react-helmet-async'
import { CircleFlag } from 'react-circle-flags'
import { useTranslation } from 'react-i18next'

import { DrawerBody, DrawerHeader, DrawerToolbar } from '@/components/atoms/Drawer'
import { MeditateFigure } from '@/components/atoms/Icons'
import { List, ListItem } from '@/components/molecules'
import api, { clientQuery, countriesQuery } from '@/config/api'
import atlasAuth from '@/config/api/auth'
import { useEventFilters } from '@/hooks/use-filters'
import { useAddClassLink } from '@/hooks/use-add-class-link'
import { useLocale } from '@/hooks/use-locale'
import { useMapController } from '@/hooks/use-map-controller'
import { useRegions } from '@/hooks/use-regions'
import { useWidgetMode } from '@/config/mode'
import { MatchingClasses } from '@/views/MatchingClasses'
import { useApproxLocation } from '@/config/store'
import {
  DEFAULT_FILTERS,
  filteredCalendarPath,
  filtersToParams,
  hasActiveFilters,
  placeName,
} from '@/lib/shape'
import { FLAG_CDN_URL } from '@/lib/flag-cdn'
import { validateWebUrl } from '@/lib/url'
import {
  CalendarButton,
  DrawerTitle,
  ExpandSheetButton,
  FilterButton,
  LocationLine,
  SearchField,
  useDrawerControl,
  useRootHeader,
  useFrameOnTop,
} from '@/views/shared'
import { ListClamp } from '@/views/ListClamp'

/** The world list narrowed to online classes, which the "Online classes" row opens. */
const ONLINE_CLASSES = `/?${filtersToParams({ ...DEFAULT_FILTERS, format: 'online' })}`

// The base view, at route `/`: the title, the place search with its location line, a leading
// "Online classes" entry, then the global country list, the
// visitor's own country first. It renders as inner content of the persistent drawer — DrawerStack
// owns the sheet, and opens this view a little taller than the others. This view is handled like
// every other one. It is simply the one with no parent, so dismissing it collapses the sheet to its
// peek.
export function CountriesView() {
  const { t } = useTranslation()
  const addClass = useAddClassLink()
  const { countryName, locale } = useLocale()
  const { standalone } = useWidgetMode()
  const { collapsed } = useDrawerControl()
  const rootHeader = useRootHeader()
  const { reset } = useMapController()
  // Once a filter is answered (`/?days=2`), the list is the matching classes, nearest the visitor,
  // as the map's pins already are; unanswered, it is the countries.
  const filters = useEventFilters()
  const answered = hasActiveFilters(filters)
  const near = useApproxLocation((s) => s.location?.place?.center)

  const { data: countries } = useSuspenseQuery(countriesQuery(locale))
  // The visitor's own country, unless they had removed the guess before this screen opened: the
  // list does not lead with a country they said is wrong. Removing it here leaves the order on
  // screen as it is, so nothing moves under the tap; the next visit to this screen sorts by size.
  const dismissedAtOpen = useRef(useApproxLocation.getState().dismissed)
  const ownCountry = useApproxLocation((s) =>
    dismissedAtOpen.current ? undefined : s.location?.countryCode,
  )
  // The visitor's own country first, then the busiest. The location is known before the first
  // render (the loader waits for `/geo.js`), so the order is settled when the list paints. This
  // component owns the display order, whatever the source — the live feed, or a seeded story.
  const sortedCountries = useMemo(() => {
    const own = (country: (typeof countries)[number]) =>
      Number(Boolean(ownCountry) && country.countryCode?.toUpperCase() === ownCountry)

    return [...countries].sort((a, b) => own(b) - own(a) || b.eventCount - a.eventCount)
  }, [countries, ownCountry])
  const { data: client } = useSuspenseQuery(clientQuery(atlasAuth.apiKey))
  // Enabled, unlike every other cache-only reader: `countriesQuery` carries no locale, so this is
  // the one read that fills the tree for the language a boot narrowed to.
  const { data: regions } = useRegions()

  // The "Online classes" entry narrows this list to them, as the Online filter does.
  const { data: onlineCount = 0 } = useQuery({
    queryKey: ['online-count'],
    queryFn: () => api.getOnlineCount(),
  })
  const showBrowseHeading = onlineCount > 0 && sortedCountries.length > 0

  // Frame the world view when this view mounts. This uses `reset()`, not an empty
  // `frameSearch`. The root view is the one place that genuinely wants the whole world, and
  // naming that intent directly is what let `frameSearch({})` stop meaning "reset" for every
  // other caller.
  useFrameOnTop(() => reset(), [reset])

  // The home region's own page comes off the tree, not the client record: a `webUrl` names the
  // page in the language it was read in, and the record is keyed per API key for the session.
  const homeId = typeof client.region === 'number' ? client.region : client.region?.id
  const homeUrl = useMemo(
    () => (homeId == null ? undefined : regions?.find((node) => node.id === homeId)?.webUrl),
    [homeId, regions],
  )
  const canonicalUrl = validateWebUrl(homeUrl)

  return (
    <>
      {standalone && (
        <Helmet>
          <title>{t('countries.title')}</title>
          {canonicalUrl && <link href={canonicalUrl} rel="canonical" />}
          {canonicalUrl && <meta content={canonicalUrl} property="og:url" />}
        </Helmet>
      )}
      {/* The root has no list toolbar, so its filter access is an icon in the header. */}
      {rootHeader && (
        <DrawerHeader className="justify-between">
          {/* A place's title, so inline it gives way to the page heading, which reads the same. */}
          <DrawerTitle isPlace title={t('countries.title')} />
          {/* A control's height even where the Filters button steps aside for the filter
              buttons, so the header, and its loading chrome, keep one height. */}
          <div className="flex min-h-8 items-center pointer-coarse:min-h-11">
            {collapsed ? <ExpandSheetButton /> : <FilterButton iconOnly />}
          </div>
        </DrawerHeader>
      )}
      <DrawerToolbar field>
        <SearchField />
      </DrawerToolbar>
      <LocationLine near="home" />
      <DrawerBody>
        {answered ? (
          <>
            {/* Inline, the classes the answers narrowed open in the calendar too. */}
            <CalendarButton inlineOnly to={filteredCalendarPath(filters)} />
            <MatchingClasses near={near} />
          </>
        ) : (
          <>
            {/* Online classes belong to no country — a leading entry that narrows this list to
                them, as the Online filter does, rather than a place in the list below. */}
            {onlineCount > 0 && (
              <List>
                <ListItem
                  count={onlineCount}
                  description={t('countries.online_subtitle')}
                  href={ONLINE_CLASSES}
                  icon={<MeditateFigure className="text-contrast-10" size={24} />}
                  label={t('countries.online_title')}
                />
              </List>
            )}
            {/* An `h2`, because inline the view's own title gives way: the inline embed's page
                heading sits directly above it, and a skipped level fails the accessibility gate. */}
            {showBrowseHeading && (
              <h2 className="px-gutter pt-4 pb-1 text-xs font-medium tracking-[0.08em] text-gray-11 uppercase">
                {t('countries.browse_heading')}
              </h2>
            )}
            <ListClamp>
              {sortedCountries.map((country) => (
                <ListItem
                  key={country.id}
                  count={country.eventCount}
                  href={country.singleEventPath ?? country.path}
                  icon={
                    country.countryCode ? (
                      <CircleFlag
                        cdnUrl={FLAG_CDN_URL}
                        className="h-full w-full rounded-full border border-divider bg-divider"
                        countryCode={country.countryCode.toLocaleLowerCase()}
                        // Matches the country-site recovery rung (molecules/Fallbacks): our own
                        // origin serves the SVG, but it still gets no host-page referrer.
                        referrerPolicy="no-referrer"
                      />
                    ) : undefined
                  }
                  label={placeName(country, countryName) ?? country.name}
                />
              ))}
            </ListClamp>
            {/* The world list names no place, so the flow opens with none (#147). The matching
                classes carry their own row. */}
            <div data-sy-add-class>
              <List>
                <ListItem {...addClass} action icon={<Plus aria-hidden size={18} />} />
              </List>
            </div>
          </>
        )}
      </DrawerBody>
    </>
  )
}
