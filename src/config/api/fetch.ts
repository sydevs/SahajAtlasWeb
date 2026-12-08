import type {
  AgnosticFeedEvent,
  AtlasConfig,
  Event,
  EventAddress,
  EventDoc,
  EventSchedule,
  EventSlim,
  GeoFeature,
  Geojson,
  PlaceAncestor,
  Region,
  RegionListItem,
  RegionNode,
  RegionShape,
  ReportForm,
  TranslationTree,
} from '@/types'
import type { EventFeatureCollection } from '@/types/payload/response-types'
import type { CalendarSourceEvent, EventFilters, GeoEvent, RegionIndex } from '@/lib/shape'
import type { Position } from 'geojson'

import sdk, { activeLocale, requestJson, validateSDKResponse } from './client'
import { CLIENT_PAGE_LIMIT, readAllPages, walkSort } from './paginate'

import {
  GEOJSON_STALE_TIME,
  REGIONS_STALE_TIME,
  WHOLESALE_GC_TIME,
  queryClient,
} from '@/config/query-client'
import { centerOfBounds, distanceKm } from '@/lib/geo'
import { EN_A11Y, loadA11yStrings, withA11y } from '@/config/a11y/a11y'
import { atlasError, reportInternalError } from '@/lib/report'
import {
  ancestorIds,
  boundsUnder,
  buildRegionMatcher,
  byDistance,
  byNextOccurrence,
  countUnder,
  eventsUnder,
  childRoute,
  childrenOf,
  DEFAULT_FILTERS,
  filtersKey,
  hasActiveFilters,
  indexRegions,
  isOnline,
  isUnverified,
  isoCountryCode,
  listsPlaces,
  matchesFilters,
  parentOf,
  partitionUnder,
  resolveImageUrl,
  safePath,
  todayISO,
} from '@/lib/shape'
import {
  AtlasConfigSchema,
  ClientSchema,
  EventDocSchema,
  EventSlimSchema,
  EventTitleSchema,
  GeoFeatureSchema,
  RegionListItemSchema,
  RegionNodeSchema,
  RegionSchema,
  RegionShapeSchema,
  ReportFormSchema,
  TRANSLATION_METADATA_KEYS,
  TranslationBundleSchema,
} from '@/types'

// These are the region fields for the geojson feed and the event reads.
// Ancestry comes from the wholesale regions dict, through parent links.
// This object has no `breadcrumbs` field. Breadcrumbs used to add about 20% to the feed size.
// `slug` and `name` control the display. The route is the server `webPath` field.
// `as const` keeps each `true` value literal. This satisfies the SDK's generated `RegionsSelect` type.
// A widened `boolean` type does not satisfy fields that require `true`.
const REGION_POPULATE = {
  regions: { slug: true, name: true, level: true, subtitle: true },
} as const

/**
 * A select over exactly the fields `AgnosticFeedEventSchema` parses, `id` aside, which always
 * comes back. A field the schema parses and this omits never arrives. One this adds is fetched
 * and then stripped.
 *
 * The two groups may select fewer members than their schema parses: the feed leaves out what
 * only the event page reads.
 *
 * ⚠ The select reaches `requestJson` as an untyped query string, so this type is the only thing
 * that checks it. The schema's own keys are pinned to the synced SahajCloud types in turn.
 */
type FeedSelect = Record<Exclude<keyof AgnosticFeedEvent, 'id' | 'address' | 'schedule'>, true> & {
  address: Partial<Record<keyof EventAddress, true>>
  schedule: Partial<Record<keyof EventSchedule, true>>
}

// These are the event fields the locale-agnostic geojson feed selects.
// `title` is the only localized field, so it is not in this list.
// `loadEventTitles` joins the title in later, per locale.
// `webPath` is the canonical route the server computes. The app navigates to it directly.
const FEED_SELECT = {
  eventType: true,
  languages: true,
  inactive: true,
  address: {
    venueName: true,
    street: true,
    room: true,
    postCode: true,
    country: true,
    region: true,
    city: true,
    latitude: true,
    longitude: true,
  },
  // The feed carries the structured recurrence fields that the resolver and cards read.
  // Issue #52 verified this pass-through.
  // So cards derive event type and status the same way the panel does.
  // The feed does not include calendar-export-only fields: monthDay, weekdayOfMonth, untilDate, exclusions.
  // The export reads those fields from the full event document.
  schedule: {
    firstDate: true,
    firstDate_tz: true,
    endTime: true,
    recurrenceType: true,
    interval: true,
    weekdays: true,
    monthlyMode: true,
    weekNumber: true,
    endingType: true,
    count: true,
    upcomingDates: true,
    icalRule: true,
  },
  region: true,
  // This is an O(1) capacity signal from SahajCloud#601.
  // It is a denormalized boolean. The feed reports fullness without a per-event count.
  registrationsFull: true,
  // The ranking signal, not a display one: `confidenceScore` is deliberately absent
  // from both this select and the event read. Every unverified listing ranks and
  // reads the same.
  verificationStage: true,
  webPath: true,
} as const satisfies FeedSelect

// ── Wholesale region tree (agnostic, cache-once) ────────────────────────────────

// This reads every region at every level in one request.
// The client derives ancestry, child lists, counts, and the 0-event gate from this dict.
// This replaces the per-navigation `getRegionDoc` and `getChildRegions` reads.
// It also replaces `getCountries`' own `/regions` read.
// Region names do not depend on locale, so the app caches this once for every language.
const REGIONS_SELECT = {
  slug: true,
  isoCode: true,
  name: true,
  subtitle: true,
  level: true,
  parent: true,
  webPath: true,
  webUrl: true,
  mapboxId: true,
  latitude: true,
  longitude: true,
} as const

// ── Region tree + feed reads (stale-while-revalidate) ───────────────────────────

// The loaders below read the shared React Query cache through
// `ensureQueryData({ revalidateIfStale: true })`.
// A cold cache awaits the fetch. It throws to an ErrorBoundary on failure, which keeps the data-layer contract.
// A warm cache returns immediately and revalidates in the background when stale.
// So a navigation past the stale window never blocks on a slow refetch.
// That slow refetch used to cause the "sometimes slow" region open.
// A plain `fetchQuery` call would block on that refetch instead.
//
// Each contract below pins `gcTime`, for its loader and its observers alike.
// These three caches fetch once and serve every reader, which is the point of this design.
// React Query counts retention from the moment the last observer unmounts.
// Some of these caches have only intermittent observers, like the titles sliver.
// Others have no observer at all in a `map=false` embed, like the feed.
//
// So the 5-minute default would evict the wholesale data during a normal idle gap.
// The next navigation would then re-download all of it.
// See `WHOLESALE_GC_TIME`.
// ⚠ The pin sits in the contract because React Query keeps the longest `gcTime` any writer of a key has stated.
// A reader that omits it leaves the retention to whoever built the entry first.
//
// Each loader also pins `retry: false`, which stays OUT of the contract. This is not a new policy.
// `fetchQuery` used to apply this same default for free, through a guard that checked for an undefined `retry` option.
// `query-client.ts` later gave the client its own `retry` default, so that guard became dead code.
//
// This setting matters because these loaders are not leaf reads.
// `getRegion`, `getCountries`, and `getEvents` await these loaders from inside a query that already retries on its own.
// A retry here would multiply with that outer retry.
// So a single failing region open could send four requests for the feed, though `MAX_QUERY_RETRIES` promised two.
// The observer layer owns retry behavior, not these loaders.

const getRegions = (): Promise<RegionNode[]> =>
  readAllPages('regions', async (page) => {
    const { docs, totalPages } = validateSDKResponse(
      await sdk.find({
        collection: 'regions',
        depth: 0,
        limit: CLIENT_PAGE_LIMIT,
        page,
        // `name` is what the tree displays by. `walkSort` adds what makes the order total.
        sort: walkSort('name'),
        select: REGIONS_SELECT,
      }),
      'regions',
    )

    return { rows: RegionNodeSchema.array().parse(docs), totalPages }
  })

/**
 * This is the wholesale region tree's query contract: its key, fetcher, and windows together.
 * The loader below shares it with every screen that reads the tree.
 * Region names carry no locale, so the tree stays locale-agnostic, and this key carries no locale.
 * It is declared here and re-exported from `config/api/index.ts`, for the reason `eventTitlesQuery` gives.
 */
export const regionsQuery = () => ({
  queryKey: ['regions'] as const,
  queryFn: getRegions,
  staleTime: REGIONS_STALE_TIME,
  // This is pinned because the default `gcTime`, 5 minutes, is SHORTER than the stale window above.
  // The tree could be evicted while still nominally fresh.
  // Every navigation after an idle gap would then re-read the whole of `/regions`. See `WHOLESALE_GC_TIME`.
  gcTime: WHOLESALE_GC_TIME,
})

// This reads the region tree through the shared React Query cache.
// So the whole app fetches and parses it once per stale window, not on every navigation.
const loadRegions = (): Promise<RegionNode[]> =>
  queryClient.ensureQueryData({
    ...regionsQuery(),
    retry: false,
    revalidateIfStale: true,
  })

// ── A place's outline ───────────────────────────────────────────────────────────

const getRegionShape = async (id: number): Promise<RegionShape | null> => {
  const doc = validateSDKResponse(
    await sdk.findByID({ collection: 'regions', id, depth: 0, select: { shape: true } }),
    `region ${id} shape`,
  )

  return RegionShapeSchema.nullable().parse(doc.shape ?? null)
}

/**
 * One country's or state's outline, read apart from the tree: a shape runs to tens of kilobytes,
 * and the tree is every place at once. Not localized, and as slow to change as the tree.
 */
export const regionShapeQuery = (id: number) => ({
  queryKey: ['region-shape', id] as const,
  queryFn: () => getRegionShape(id),
  staleTime: REGIONS_STALE_TIME,
  gcTime: WHOLESALE_GC_TIME,
})

/** The outline a country's or state's page frames and draws, or null where it has none. */
const loadRegionShape = (node: RegionNode): Promise<RegionShape | null> =>
  node.level === 'country' || node.level === 'region'
    ? queryClient
        .ensureQueryData({ ...regionShapeQuery(node.id), retry: false, revalidateIfStale: true })
        // The page frames by its classes without one, so a failed read costs only the outline.
        .catch((error: unknown) => {
          reportInternalError(error, `region ${node.id} shape`)

          return null
        })
    : Promise.resolve(null)

// ── GeoJSON feed (agnostic geometry + counts) ──────────────────────────────────

const getGeojson = async (): Promise<Geojson> => {
  const features = await readAllPages('geojson feed', async (page) => {
    // This is a custom, non-CRUD endpoint.
    // So this call uses the SDK's raw `request` helper, not `sdk.find`.
    // The `select` and `populate` options still travel in the query string, as before.
    // The endpoint forwards `limit` / `page` / `sort` straight into its own `payload.find`.
    const data = await requestJson<EventFeatureCollection>({
      method: 'GET',
      path: '/events/geojson',
      args: {
        depth: 1,
        limit: CLIENT_PAGE_LIMIT,
        page,
        sort: walkSort(),
        select: FEED_SELECT,
        populate: REGION_POPULATE,
      },
    })

    // ⚠ `totalPages` off the RAW response: every schema here strips it (docs/rules/data-layer.md).
    return { rows: GeoFeatureSchema.array().parse(data.features), totalPages: data.totalPages }
  })

  // The features are parsed; the container is this schema's only other member, so re-parsing the
  // merge would pay for the app's largest zod pass twice.
  return { type: 'FeatureCollection', features }
}

/**
 * This is the feed's query contract: its key, fetcher, and windows together.
 * The loader below shares it with every screen that observes the feed, the map included.
 * The feed does not depend on locale, so its key carries no locale value.
 * A language switch does not refetch the feed. It refetches only the titles sliver.
 * It is declared here and re-exported from `config/api/index.ts`, for the reason `eventTitlesQuery` gives.
 */
export const geojsonQuery = () => ({
  queryKey: ['geojson'] as const,
  queryFn: getGeojson,
  staleTime: GEOJSON_STALE_TIME,
  gcTime: WHOLESALE_GC_TIME,
})

// The hierarchy fetchers and the events fetchers all need the same feed.
// This reads the feed through the shared React Query cache, under the same key the map uses.
// So the app fetches and parses the feed once per stale window, not on every navigation.
const loadGeojson = (): Promise<Geojson> =>
  queryClient.ensureQueryData({
    ...geojsonQuery(),
    retry: false,
    revalidateIfStale: true,
  })

// ── Per-locale event titles (the one localized field, split off the feed) ───────

// `title` is the only localized field on an event card.
// So this reads titles on their own, as a lean id-to-title map from `GET /api/events`, instead of reading the whole feed.
// The cache key includes locale, so a language switch refetches only this map.
// This map is about 5% of the feed's weight. The locale-agnostic feed and region tree stay cached.
const getEventTitles = async (): Promise<Map<number, string>> => {
  const titles = await readAllPages('event titles', async (page) => {
    const { docs, totalPages } = validateSDKResponse(
      await sdk.find({
        collection: 'events',
        depth: 0,
        limit: CLIENT_PAGE_LIMIT,
        page,
        sort: walkSort(),
        select: { title: true },
      }),
      'event titles',
    )

    return { rows: EventTitleSchema.array().parse(docs), totalPages }
  })

  return new Map(titles.map((doc) => [doc.id, doc.title ?? '']))
}

/**
 * This is the titles sliver's query contract: its key, fetcher, and stale window together.
 *
 * The loader below shares this contract. Two screens also share it, reading the same sliver
 * CACHE-ONLY: the drawer's loading and error chrome, to name the event whose view cannot render,
 * and the map's pin popover, to name the class under the pointer.
 * Both reads set `enabled: false`. So a mismatched key would not throw an error.
 * It would silently miss, and the title would stop appearing on every fallback screen, with every check still passing.
 *
 * This contract lives here, not with the other factories in `config/api/index.ts`,
 * because that module imports this one. `index.ts` re-exports it, so callers still find every factory together.
 */
export const eventTitlesQuery = (locale: string) => ({
  queryKey: ['event-titles', locale] as const,
  queryFn: getEventTitles,
  staleTime: GEOJSON_STALE_TIME,
  // This cache is the most eviction-prone of the three.
  // Every mounted observer reads it with `enabled: false`, so no screen turns this into a fetch.
  // This value is pinned so a locale's titles fetch once per session, not once per idle gap.
  gcTime: WHOLESALE_GC_TIME,
})

const loadEventTitles = (): Promise<Map<number, string>> =>
  queryClient.ensureQueryData({
    // This uses the shared factory.
    // Every request sends the resolved locale through `activeLocale` and `applyRequestContext`.
    // The drawer's fallback chrome reads this same sliver cache-only.
    // So the key must have exactly one definition.
    ...eventTitlesQuery(activeLocale()),
    retry: false,
    revalidateIfStale: true,
  })

// This type pairs a feature with its region ancestry: the direct region plus the full parent chain.
// It is compatible with `GeoEvent`, so the hierarchy helpers can aggregate over it.
// The `feature` field stays attached, for building the event list.
// The app computes this once per feature.
type IndexedFeature = GeoEvent & { feature: GeoFeature }

const indexFeatures = (geojson: Geojson, regions: RegionIndex<RegionNode>): IndexedFeature[] =>
  geojson.features.map((feature) => ({
    feature,
    point: feature.geometry?.coordinates ?? null,
    // An online event belongs to no place.
    // The code classifies it by `eventType`, never by geometry.
    // A coordinate-less offline event still counts as located.
    online: isOnline(feature.properties),
    // This is the full ancestry, from the event itself up through its country.
    // It walks up the region tree from the event's direct region id.
    // The feed needs no breadcrumbs field for this.
    ancestorIds: ancestorIds(regions, feature.properties.region.id),
  }))

// The region index and the per-feature ancestry are pure derivations of the cached region tree and geojson feed.
// React Query returns both with a stable reference until a refetch replaces them.
// So this memoizes the derivation on those references.
// The app computes the derivation once per feed load and reuses it across every navigation.
// This avoids an O(regions) plus O(features) re-index on each `getCountries` or `getRegion` call.
// A refetch swaps the reference, and the memo recomputes on the next read.
let feedMemo: {
  regions: RegionNode[]
  geojson: Geojson
  index: RegionIndex<RegionNode>
  events: IndexedFeature[]
} | null = null

const indexedFeed = (regions: RegionNode[], geojson: Geojson) => {
  if (feedMemo && feedMemo.regions === regions && feedMemo.geojson === geojson) return feedMemo

  const index = indexRegions(regions)

  feedMemo = { regions, geojson, index, events: indexFeatures(geojson, index) }

  return feedMemo
}

// The features a browse list counts and shows: the same check the map applies to its pins, so a
// filtered URL can't show a pin count and a list that disagree. Framing keeps using the full set.
const visibleFeatures = (
  events: IndexedFeature[],
  regions: RegionNode[],
  filters?: EventFilters,
): IndexedFeature[] => {
  if (!filters || !hasActiveFilters(filters)) return events

  const matchesRegion = buildRegionMatcher(regions, filters.region)
  const today = todayISO()

  return events.filter((event) =>
    matchesFilters(event.feature.properties, filters, today, matchesRegion),
  )
}

// This builds a list or map item from an agnostic feed feature.
// It joins the localized `title` from the per-locale titles map.
// It falls back to an empty string if a title is missing, so a data gap cannot fail the parse.
// The feed carries the canonical `webPath` value.
// This falls back to a flat `/id` route only when `webPath` is absent.
const toSlim = (
  feature: GeoFeature,
  title: string | undefined,
  ancestry: PlaceAncestor[],
  from?: Position,
): EventSlim =>
  EventSlimSchema.parse({
    ...feature.properties,
    title: title ?? '',
    path: safePath(feature.properties.webPath) ?? `/${feature.properties.id}`,
    distance: from && feature.geometry ? distanceKm(from, feature.geometry.coordinates) : undefined,
    ancestry,
  })

/** A class's region and every region above it, nearest first, as the place lines name them. */
const ancestryOf = (index: RegionIndex<RegionNode>, regionId: number): PlaceAncestor[] =>
  ancestorIds(index, regionId).flatMap((id) => {
    const node = index.byId.get(id)

    return node ? [{ id, level: node.level, name: node.name, isoCode: node.isoCode }] : []
  })

// ── Region-tree derivation (routes, ISO code, list items) ───────────────────────

// The server computes the canonical route, `webPath`.
// This falls back to a flat `/slug` route.
// This function is exported so the live-preview controller in issue #40 reuses the same route derivation.
//
// The fallback route is guarded too, not only `webPath`.
// `slug` is an unconstrained server string, so `/${slug}` becomes text inside an href.
// A slug of `/evil.com` would produce `//evil.com`.
// react-router then renders that foreign-origin target as a plain anchor.
// A click would redirect the same tab to that foreign origin, inside the host page.
// This risk predates issue #89. That issue also puts this route on the error screen.
// A lost viewer scans that one screen for something to click.
// `'/'` is the last resort. It is always safe and it always exists.
export const regionRoute = (node: RegionNode): string =>
  safePath(node.webPath) ?? safePath(`/${node.slug}`) ?? '/'

// The ISO alpha-2 country code, which drives the flag and the localized name. It is the country's
// own `isoCode` (SahajCloud#1360), not its slug: a country with no code shows no flag.
const countryCodeOf = (node: RegionNode): string | undefined => isoCountryCode(node.isoCode)

// A place holding exactly one class has no list worth showing, so its row opens the class, at
// its own address under the place. `under` is every class under the place, online ones included:
// one located class beside an online one is still two to choose from.
const singleEventPath = (under: IndexedFeature[], node: RegionNode): string | undefined => {
  if (under.length !== 1 || under[0].online) return undefined

  const route = regionRoute(node)
  const { id, webPath } = under[0].feature.properties
  const own = safePath(webPath)

  return own?.startsWith(`${route}/`) ? own : childRoute(route, id)
}

const toListItem = (
  node: RegionNode,
  eventCount: number,
  singleEventPath?: string,
): RegionListItem =>
  RegionListItemSchema.parse({
    id: node.id,
    slug: node.slug,
    level: node.level,
    name: node.name ?? node.slug,
    subtitle: node.subtitle,
    eventCount,
    path: regionRoute(node),
    singleEventPath,
  })

// This orders a region list by event count, from busiest to quietest.
// A stable sort keeps equal counts in the order the server sent them.
const byEventCountDesc = (a: RegionListItem, b: RegionListItem) => b.eventCount - a.eventCount

// ── Hierarchy fetchers (region tree + geojson-derived counts/bounds) ────────────

/**
 * The page of the first region stored under one of a searched place's Mapbox ids
 * (`geocodeRegionIds`, most specific first) that holds a class passing `filters`, with the `id`
 * that matched, or `undefined` to search around the place instead: an empty region's page would
 * say so, where the search lists the nearest classes. It takes the cached tree and feed rather
 * than loading them, so a pick never waits on a cold read.
 *
 * The matched id is reported because a climbed candidate can resolve to the page the pick was
 * made from, and the caller must tell that apart from a pick of the page itself.
 */
export const searchedRegionRoute = (
  regions: RegionNode[] | undefined,
  geojson: Geojson | undefined,
  ids: readonly string[],
  filters?: EventFilters,
): { id: string; route: string } | undefined => {
  if (!regions || !geojson) return undefined

  const visible = visibleFeatures(indexedFeed(regions, geojson).events, regions, filters)

  for (const id of ids) {
    const node = regions.find((region) => region.mapboxId === id)

    if (node && countUnder(visible, node.id) > 0) return { id, route: regionRoute(node) }
  }

  return undefined
}

// This builds the home and search country list.
// It lists level=country regions with counts and ISO codes.
// It derives both from the cached region tree and feed, with no dedicated `/regions` read.
// It reads no titles, because a country card shows no event title.
// So this list stays locale-agnostic.
const getCountries = async (filters?: EventFilters): Promise<RegionListItem[]> => {
  const [regions, geojson] = await Promise.all([loadRegions(), loadGeojson()])
  const events = visibleFeatures(indexedFeed(regions, geojson).events, regions, filters)

  // Ordering is the list's own concern, not the feed's.
  // `CountriesView` sorts by event count.
  // So the display order holds even for a seeded story with an unsorted mock.
  return regions
    .filter((node) => node.level === 'country')
    .map((node) => {
      const under = eventsUnder(events, node.id)

      return RegionListItemSchema.parse({
        id: node.id,
        slug: node.slug,
        level: node.level,
        name: node.name ?? node.slug,
        countryCode: countryCodeOf(node),
        eventCount: under.length,
        path: regionRoute(node),
        singleEventPath: singleEventPath(under, node),
      })
    })
    .filter((country) => country.eventCount > 0)
}

/**
 * This is the country list's query contract: its key and fetcher together.
 * `CountriesView`'s suspending read and the boot warm-up both build it here, since a warm-up
 * under a divergent key would silently never hit. Filters join the key only when active.
 * It is declared here and re-exported from `config/api/index.ts`, for the reason `eventTitlesQuery` gives.
 */
export const countriesQuery = (filters?: EventFilters) => ({
  queryKey:
    filters && hasActiveFilters(filters)
      ? (['countries', filtersKey(filters)] as const)
      : (['countries'] as const),
  queryFn: () => getCountries(filters),
})

// The placeless online classes the home list badges, through the same `visibleFeatures` predicate
// its country counts use. `matchesFilters` alone reads a selected region as no restriction
// (`filters.ts`), so a view counting the feed itself would badge online classes worldwide while
// every card below it honoured a `?region=` cut.
const getOnlineCount = async (filters?: EventFilters): Promise<number> => {
  const [regions, geojson] = await Promise.all([loadRegions(), loadGeojson()])
  const events = visibleFeatures(indexedFeed(regions, geojson).events, regions, filters)

  return events.filter((event) => isOnline(event.feature.properties)).length
}

// This is one fetcher for every region level.
// Parent levels, `country` and `region`, list their child regions as cards.
// Leaf levels, `city` and `venue`, list their located events instead.
// Every level also rolls up the placeless online events under it.
// The cached region tree supplies the node, its children, and its ancestry.
// The feed supplies bounds, center, and counts.
// The per-locale titles map supplies event titles, joined by id.
const getRegion = async (slug: string, filters?: EventFilters): Promise<Region> => {
  const [regions, geojson, titles] = await Promise.all([
    loadRegions(),
    loadGeojson(),
    loadEventTitles(),
  ])
  const { index, events } = indexedFeed(regions, geojson)
  const node = index.bySlug.get(slug)

  if (!node) throw atlasError('not-found', `Region not found: ${slug}`)
  const shape = loadRegionShape(node)

  // A region with no events under it, located or online, still resolves.
  // The view then renders `EmptyEventList`.
  // This used to throw a 404 into the error boundary instead.
  // Nothing a viewer could press there would help.
  // A retry there fails the same way. This is not a wrong turn. See issue #89.
  // `getCountries` still hides 0-event countries from the home list.
  // So a viewer reaches this state only through a direct link, or through a region whose events have all ended.
  // A viewer never reaches it by browsing in.
  const visible = visibleFeatures(events, regions, filters)
  const eventCount = countUnder(visible, node.id)
  const path = regionRoute(node)
  const isParent = listsPlaces(node.level)
  const bounds = boundsUnder(events, node.id)

  // Parent regions split their located events across child regions.
  // A leaf region has no children, so every located event lands in `direct`.
  // Online events roll up at every level.
  const children = isParent ? childrenOf(index, node.id) : []
  const { byChild, direct, online } = partitionUnder(
    visible,
    node.id,
    children.map((child) => child.id),
  )

  // Any child with 1 or more located events renders a card.
  // Its badge shows the located count.
  // An online-only or empty child gets no card. Its online events still roll up below.
  const subregions: RegionListItem[] = []

  for (const child of children) {
    const located = byChild.get(child.id) ?? []
    // Only a child holding one located class can hold one class in all, so only then are the
    // online classes under it looked for.
    const under =
      located.length === 1
        ? [...located, ...online.filter((event) => event.ancestorIds.includes(child.id))]
        : located

    if (located.length > 0)
      subregions.push(toListItem(child, located.length, singleEventPath(under, child)))
  }
  subregions.sort(byEventCountDesc)

  // This nests each event under this region's own path.
  // So navigating to the event keeps the full region ancestry in the URL.
  // An event's own `webPath` is flat, and often null.
  // Without this nesting, the event would stack straight on the country list instead.
  const nest = (indexed: IndexedFeature): EventSlim => {
    const slim = toSlim(
      indexed.feature,
      titles.get(indexed.feature.properties.id),
      ancestryOf(index, indexed.feature.properties.region.id),
    )

    return { ...slim, path: childRoute(path, slim.id) }
  }

  const directEvents = direct.map(nest)

  // A place holding exactly one in-person class and nothing else opens that class: a list of one
  // is an extra tap, and its row already takes that shortcut. A sole child place with one class
  // counts too — Luxembourg holds only the city of Luxembourg, which holds one class. A filter
  // keeps the page, since the one class left is only what passed it.
  const loneClass =
    (filters && hasActiveFilters(filters)) || online.length > 0
      ? undefined
      : directEvents.length === 0 && subregions.length === 1
        ? subregions[0].singleEventPath
        : subregions.length === 0 && directEvents.length === 1
          ? directEvents[0].path
          : undefined

  return RegionSchema.parse({
    id: node.id,
    slug: node.slug,
    name: node.name ?? node.slug,
    level: node.level,
    subtitle: node.subtitle,
    countryCode: node.level === 'country' ? countryCodeOf(node) : undefined,
    // This total counts located events plus online events.
    // So a subtree holding only online events still renders.
    eventCount,
    bounds,
    shape: await shape,
    center: bounds ? centerOfBounds(bounds) : null,
    path,
    parentPath: parentOf(path),
    webUrl: node.webUrl,
    subregions,
    singleEventPath: loneClass,
    // These are located events directly under this region.
    // For a leaf, these are its own events.
    // A parent region usually has none. A viewer reaches a child's events through the child's card instead.
    // Feed order otherwise, with unverified listings moved to the end. Two passes, so
    // the relative order inside each group survives. `onlineEvents` below keeps its
    // soonest-first ordering instead: that one is a real ranking, and a partition would
    // override it.
    events: [
      ...directEvents.filter((event) => !isUnverified(event)),
      ...directEvents.filter(isUnverified),
    ],
    // These are placeless online events under the region, ordered by soonest next occurrence.
    onlineEvents: online.map(nest).sort(byNextOccurrence),
  })
}

// ── Filtered feed (shared by the events list + the calendar) ─────────────────────

// This returns the feed features that pass the applied filters.
// The region cut uses the SAME `matchesFilters` predicate that the map, list, and count share.
// This return value also carries the per-locale titles, for joining.
// This keeps `getEvents` and `getCalendarEvents` on exactly one predicate.
const filteredFeed = async (
  filters: EventFilters,
): Promise<{
  features: GeoFeature[]
  titles: Map<number, string>
  index: RegionIndex<RegionNode>
}> => {
  const [geojson, titles, regions] = await Promise.all([
    loadGeojson(),
    loadEventTitles(),
    loadRegions(),
  ])
  // The region cut needs the region tree.
  // This builds the matcher only when a viewer selects a region.
  // An undefined matcher means no restriction, so the common path is unaffected.
  const matchesRegion = buildRegionMatcher(regions, filters.region)
  const today = todayISO()

  return {
    features: geojson.features.filter((f) =>
      matchesFilters(f.properties, filters, today, matchesRegion),
    ),
    titles,
    index: indexedFeed(regions, geojson).index,
  }
}

// ── Events near a point (from the feed, sorted by distance) ─────────────────────

const getEvents = async (
  latitude: number,
  longitude: number,
  filters: EventFilters = DEFAULT_FILTERS,
): Promise<EventSlim[]> => {
  const { features, titles, index } = await filteredFeed(filters)
  const from: Position = [longitude, latitude]

  // This returns the WHOLE matching set, ranked by distance, with no cap. `getCalendarEvents` works the same way.
  // This code used to slice the list to the nearest 50 results here.
  // That slice truncated the pool before the client sorted it.
  // So the order really meant "best among the 50 nearest."
  // Match #51 was then permanently out of reach.
  // Paging is a render budget, not a network one.
  // The app fetches and caches the feed once. The list then reveals this set a page at a time. See `revealRows` in `@/lib/shape/reveal`.
  // The rendered set can still differ from the map. The map has no geometry for online events, and it applies no distance cut.
  //
  // This code uses `byDistance` instead of the inline subtraction it used to do.
  // Two distanceless online events used to produce `Infinity - Infinity`, which is `NaN`, an invalid comparator result.
  // That bug stayed hidden while the nearest-50 slice kept online events off the rendered list.
  // Without the cap, online events always form the list's tail.
  // So this guarded comparator is the correct one to use.
  return features
    .map((feature) =>
      toSlim(
        feature,
        titles.get(feature.properties.id),
        ancestryOf(index, feature.properties.region.id),
        from,
      ),
    )
    .sort(byDistance)
}

// ── Calendar source events (the whole filtered set, for occurrence expansion) ────

// This returns every event matching the filters, shaped for `CalendarView`'s occurrence expansion.
// Each entry joins the event's title with its canonical route.
// Unlike `getEvents`, this list is not ranked by distance, and it has no cap.
// A calendar shows the whole matching set, online events included.
// The client expands each event's `upcomingDates` field into per-occurrence entries.
const getCalendarEvents = async (
  filters: EventFilters = DEFAULT_FILTERS,
): Promise<CalendarSourceEvent[]> => {
  const { features, titles, index } = await filteredFeed(filters)

  return features.map((feature) => ({
    id: feature.properties.id,
    title: titles.get(feature.properties.id) ?? '',
    path: safePath(feature.properties.webPath) ?? `/${feature.properties.id}`,
    eventType: feature.properties.eventType,
    schedule: feature.properties.schedule,
    address: feature.properties.address,
    region: feature.properties.region,
    ancestry: ancestryOf(index, feature.properties.region.id),
  }))
}

// ── Single event detail ─────────────────────────────────────────────────────────

/**
 * This shapes a parsed event document into the view-model `Event` type.
 * It resolves image URLs at the data boundary.
 * SahajCloud serves relative URLs in dev. A null url means a file-less image, and it stays null so the UI skips it.
 * It also derives a safe `path` value from `webPath`.
 * This function is exported so live preview in issue #40 reuses the same shaping.
 * Live preview applies this shaping to documents pushed over the postMessage stream, not only to fetched ones.
 */
export const shapeEventDoc = (event: EventDoc): Event => ({
  ...event,
  images: event.images.map((image) =>
    image.url ? { ...image, url: resolveImageUrl(image.url) } : image,
  ),
  path: safePath(event.webPath) ?? `/${event.id}`,
})

const getEventDoc = async (id: number): Promise<EventDoc> => {
  // This call sets no `disableErrors` option.
  // So a missing or failed read throws to the ErrorBoundary, the same way the old axios 404 did.
  // `validateSDKResponse` also narrows away the nullable return type.
  const doc = validateSDKResponse(
    await sdk.findByID({
      collection: 'events',
      id,
      depth: 1,
      // This select list has no `onlineUrl` field.
      // Atlas never shows a join link. The CMS delivers it after registration. See issue #52.
      select: {
        title: true,
        eventType: true,
        languages: true,
        inactive: true,
        address: true,
        schedule: true,
        description: true,
        images: true,
        contactPhone: true,
        contactName: true,
        website: true,
        registrationMode: true,
        externalRegistrationUrl: true,
        registrationLimit: true,
        registrationsFull: true,
        registrationQuestions: true,
        // Virtual, and resolved on this single-document read only — `null` on every list read
        // and absent from the feed. SahajCloud's `ensureVirtualFieldDeps` re-adds the `region`
        // it is computed from on its own.
        offersMailingList: true,
        region: true,
        verificationStage: true,
        webPath: true,
        webUrl: true,
        // `defaultPopulate: false` upstream, so an unlisted field comes back absent
        // rather than null. The calendar menu's subscribe rows are built over it.
        calendarFeedUrl: true,
      },
      populate: {
        ...REGION_POPULATE,
        // `url` is a virtual field. SahajCloud derives it from `filename`.
        // So this select list must include `filename`, or `url` comes back null.
        // `thumbnailURL` does not exist on this collection.
        // Cloudflare Images flexible variants replaced fixed sizes here.
        images: { url: true, filename: true, alt: true, width: true, height: true },
      },
    }),
    `event ${id}`,
  )

  return EventDocSchema.parse(doc)
}

// This raw fetch stays a separate function.
// Live preview in issue #40 seeds `useLivePreview` with the unshaped document.
// It also merges live messages against that unshaped document.
// The caller shapes the result only afterward, before injection.
//
// The region tree names the class's state and country on its page. It is read beside the
// document, never before it, and a failed read leaves the page without them rather than failing it.
const getEvent = async (id: number): Promise<Event> => {
  const [doc, regions] = await Promise.all([getEventDoc(id), loadRegions().catch(() => undefined)])
  const event = shapeEventDoc(doc)

  return regions && event.region
    ? { ...event, ancestry: ancestryOf(indexRegions(regions), event.region.id) }
    : event
}

// ── Widget bootstrap (client config + atlas-wide defaults) ───────────────────────

const getClient = async () => {
  // This reads through the raw `request` helper, not `sdk.me()`.
  // SahajCloud requires an explicit `select` on every client read.
  // The bare `sdk.me()` call sends no `select`, `populate`, or `depth` option.
  // The trade-off: the type checker does not check this one `select` object, because this endpoint is not a typed collection read.
  // The runtime gate still checks it, though.
  const { user } = await requestJson<{ user?: unknown }>({
    method: 'GET',
    path: '/clients/me',
    args: {
      depth: 1,
      select: {
        title: true,
        color1: true,
        color2: true,
        color3: true,
        allowedDomains: true,
        clientId: true,
        region: true,
        // `routing=path` mode reads its prefix from `canonical.embed`. See `mountPrefix`.
        canonical: true,
      },
      populate: { regions: { slug: true, name: true, level: true, webPath: true, webUrl: true } },
    },
  })

  if (!user) throw atlasError('config', 'Not authenticated as an Atlas client')

  return ClientSchema.parse(user)
}

// ── UI copy and the language set (issue #198) ────────────────────────────────────

// These are the translation groups the widget renders — the top-level groups of the key
// declaration, `config/translations/schema.json`. `emails`, `event.auto_title` and `seo` are
// deliberately absent: each holds copy SahajCloud's own server reads, with no widget surface, so
// asking for them would ship a registrant email template into a public bundle for nothing.
//
// ⚠ **Spelled out, not derived from the declaration, and exported so a spec can hold the two
// together.** The SDK type-checks a `select` against the generated CMS types, which needs these
// `true` literals — an object composed at runtime widens to `Record<string, unknown>` and the
// check is gone. So the list stays duplicated here and `src/config/translations.test.ts` pins it
// against the declaration instead, `event`'s sub-groups included.
export const TRANSLATION_SELECT = {
  common: true,
  countries: true,
  search: true,
  filters: true,
  calendar: true,
  event: { display: true, actions: true, recurrence: true, feedback: true },
  share: true,
  registration: true,
  submit: true,
  correction: true,
  errors: true,
} as const

// This drops Payload's own document metadata before the bundle reaches i18next.
// `id` is a number and `_status`/`createdAt`/`updatedAt` are strings, so left in place i18next
// would resolve them as translation keys, and the snapshot gate in `translations.test.ts` would
// be reconciling four keys nothing can ever render.
const stripMetadata = (bundle: unknown): unknown => {
  if (!bundle || typeof bundle !== 'object') return bundle

  return Object.fromEntries(
    Object.entries(bundle as Record<string, unknown>).filter(
      ([key]) =>
        !TRANSLATION_METADATA_KEYS.includes(key as (typeof TRANSLATION_METADATA_KEYS)[number]),
    ),
  )
}

const getAtlasConfig = async (): Promise<AtlasConfig> => {
  const config = validateSDKResponse(
    await sdk.findGlobal({
      slug: 'sy-atlas-config',
      depth: 0,
      // `depth: 0` keeps `reportIssueForm` a bare id. The form itself is a separate read, so
      // that one can select its own fields — and so it never populates `recipient`.
      select: { availableLocales: true, reportIssueForm: true },
    }),
    'sy-atlas-config',
  )

  return AtlasConfigSchema.parse(config)
}

/**
 * This reads the authored report-issue form named on `sy-atlas-config` (issue #216).
 *
 * ⚠ **The `select` must never name `recipient` or `client`.** `recipient` is a relationship to a
 * manager, so a populated read would hand a person's name and email address to every browser on
 * every host page. SahajCloud locks that field against client reads (SahajCloud#813), and this
 * list is the half of that lock we own: it asks for nothing but what the form renders.
 */
const getReportForm = async (id: number): Promise<ReportForm> => {
  const form = validateSDKResponse(
    await sdk.findByID({
      collection: 'forms',
      id,
      depth: 0,
      select: {
        fields: true,
        submitButtonLabel: true,
        confirmationType: true,
        confirmationMessage: true,
      },
    }),
    `form ${id}`,
  )

  return ReportFormSchema.parse(form)
}

// This reads ONE locale's bundle, naming the locale explicitly.
// The explicit `?locale=` is the reason `applyRequestContext` only fills the parameter in when
// it is absent: this is the one request in the app whose locale is not the active UI language.
// Fetching `fr` while the widget still shows English is the normal case — it is how the widget
// gets to French at all.
const getTranslations = async (locale: string): Promise<TranslationTree> => {
  const bundle = validateSDKResponse(
    await sdk.findGlobal({
      slug: 'sy-atlas-translations',
      locale: locale as Parameters<typeof sdk.findGlobal>[0]['locale'],
      depth: 0,
      select: TRANSLATION_SELECT,
    }),
    `sy-atlas-translations (${locale})`,
  )

  return TranslationBundleSchema.parse(stripMetadata(bundle))
}

/**
 * These two contracts live here, beside their fetchers, for the reason `eventTitlesQuery` does:
 * `config/api/index.ts` imports this module, so declaring them there would close a cycle.
 * Their callers import them from here: that module re-exports the three wholesale caches only.
 *
 * Both windows match the region tree's. This is operator-set copy on a human editing cadence,
 * not event data, and `WHOLESALE_GC_TIME` keeps a bundle for the session rather than re-reading
 * it after every idle gap — the same reasoning `regionsQuery` spells out.
 *
 * `retryOnMount: false` matters here and nowhere else. A failed translations read must not
 * re-fire on every remount of every component that reads a string: the widget already renders
 * in English when a bundle does not arrive (`applyLocale`), so a retry storm would buy a
 * viewer nothing they can see.
 */
export const ATLAS_CONFIG_STALE_TIME = REGIONS_STALE_TIME

export const atlasConfigQuery = () => ({
  queryKey: ['atlas-config'] as const,
  queryFn: getAtlasConfig,
  staleTime: ATLAS_CONFIG_STALE_TIME,
  gcTime: WHOLESALE_GC_TIME,
  retryOnMount: false,
})

/**
 * A locale's bundle is SahajCloud's copy with this repo's screen-reader strings mounted on it
 * (`config/a11y/`), so the cache, the warm-up and `applyLocale` all hold the one tree.
 *
 * A strings chunk that fails to load is reported and leaves those keys to English: a viewer
 * should not lose the whole language over the copy only a screen reader speaks.
 */
const getLocaleBundle = async (locale: string): Promise<TranslationTree> => {
  const [bundle, a11y] = await Promise.all([
    getTranslations(locale),
    loadA11yStrings(locale).catch((error: unknown) => {
      reportInternalError(error, `screen-reader strings (${locale})`)

      return EN_A11Y
    }),
  ])

  return withA11y(bundle, a11y)
}

export const translationsQuery = (locale: string) => ({
  queryKey: ['translations', locale] as const,
  queryFn: () => getLocaleBundle(locale),
  staleTime: ATLAS_CONFIG_STALE_TIME,
  gcTime: WHOLESALE_GC_TIME,
  retryOnMount: false,
})

// ── Bootstrap warm-up (break the clients/me → data waterfall) ────────────────────

// This starts warming the locale-agnostic caches, the region tree and the geojson feed, as soon as the API key is set.
// It runs in parallel with the client bootstrap.
// The app suspends on `clients/me` (see `AppShell`), which would otherwise serialize every map or hierarchy read behind it.
// This function deliberately does not warm titles here.
// Titles key on the UI locale, and AppShell does not resolve that locale until after `clients/me`.
// So warming titles at mount would fetch under the wrong locale key, and the app would fetch them again anyway.
// This warm-up is best-effort and idempotent, since React Query merges in-flight fetches for the same key.
// This function swallows any failure.
// The real read's ErrorBoundary surfaces that failure later, instead of an unhandled rejection.
const warmCaches = (): void => {
  void loadGeojson().catch(() => {})
  void loadRegions().catch(() => {})
  // The unfiltered root list derives from those two with no request of its own. Cold, the root
  // drawer suspends the moment the app's boundary reveals, and React 19 holds each fallback it
  // shows for at least 300 ms, so a boot would pay that hold twice.
  void queryClient.prefetchQuery(countriesQuery()).catch(() => {})
}

/**
 * These two warm the boot reads that decide what the viewer READS, rather than what they see.
 *
 * They are separate from `warmCaches` because they are fired from a different place, for a
 * different reason. `warmCaches` fills locale-agnostic data caches once the API key is set.
 * These run beside `clients/me` — from `App`'s mount effect and, in path mode, from `PathBoot`,
 * which reads the client record above `App`. PR #168 measured the difference: warmed in
 * parallel the config settled 1 ms after `clients/me`; serialized behind it, the language
 * flipped in front of the viewer.
 *
 * They are best-effort and idempotent, like `warmCaches`: React Query merges an in-flight fetch
 * for the same key, so firing both from both places costs one request each. A failure is
 * swallowed here and answered where it matters — `use-available-locales` offers English only, and
 * `applyLocale` stays on English.
 */
const warmConfig = (): void => {
  void queryClient.prefetchQuery(atlasConfigQuery()).catch(() => {})
}

const warmTranslations = (locale: string): void => {
  void queryClient.prefetchQuery(translationsQuery(locale)).catch(() => {})
}

export default {
  getGeojson,
  getRegions,
  getCountries,
  getOnlineCount,
  getEvents,
  getCalendarEvents,
  getRegion,
  getEvent,
  getEventDoc,
  getClient,
  getAtlasConfig,
  getReportForm,
  getTranslations,
  warmCaches,
  warmConfig,
  warmTranslations,
}
