import type {
  FeedEvent,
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

import { keepPreviousData } from '@tanstack/react-query'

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
  countryCodeOf,
  eventsUnder,
  childRoute,
  childrenOf,
  filtersKey,
  hasActiveFilters,
  indexRegions,
  placeAncestry,
  isOnline,
  isUnverified,
  listsPlaces,
  matchesFilters,
  parentOf,
  partitionUnder,
  resolveImageUrl,
  safePath,
  searchAreaOf,
  todayISO,
} from '@/lib/shape'
import {
  AtlasConfigSchema,
  ClientSchema,
  EventDocSchema,
  EventSlimSchema,
  GeoFeatureSchema,
  RegionListItemSchema,
  RegionNodeSchema,
  RegionSchema,
  RegionShapeSchema,
  ReportFormSchema,
  TRANSLATION_METADATA_KEYS,
  TranslationBundleSchema,
} from '@/types'

// No `breadcrumbs` field: it added about 20% to the feed size, and ancestry comes from the
// wholesale regions dict through parent links instead.
// `as const` keeps each `true` literal — a widened `boolean` does not satisfy the SDK's generated
// `RegionsSelect`, whose fields require `true`.
const REGION_POPULATE = {
  regions: { slug: true, name: true, level: true, subtitle: true },
} as const

/**
 * A select over exactly the fields `FeedEventSchema` parses, `id` aside. Either group may select
 * fewer members than its schema parses: the feed leaves out what only the event page reads.
 *
 * ⚠ The select reaches `requestJson` as an untyped query string, so this type is the only thing
 * checking it. The schema's own keys are pinned to the synced SahajCloud types in turn.
 */
type FeedSelect = Record<Exclude<keyof FeedEvent, 'id' | 'address' | 'schedule'>, true> & {
  address: Partial<Record<keyof EventAddress, true>>
  schedule: Partial<Record<keyof EventSchedule, true>>
}

// These are the event fields the geojson feed selects.
// `webPath` is the canonical route the server computes. The app navigates to it directly.
const FEED_SELECT = {
  title: true,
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
  // The structured recurrence fields the resolver and cards read, so a card derives type and
  // status the same way the panel does (issue #52 verified the pass-through).
  // The calendar-export-only fields — monthDay, weekdayOfMonth, untilDate, exclusions — are absent:
  // the export reads those off the full event document.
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

// ── Wholesale region tree (one per locale, cache-once) ──────────────────────────

// Every region at every level in one request: the client derives ancestry, child lists, counts
// and the 0-event gate from this dict.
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
  bbox: true,
} as const

// ── Region tree + feed reads (stale-while-revalidate) ───────────────────────────

// The loaders below read the shared React Query cache through
// `ensureQueryData({ revalidateIfStale: true })`: a warm cache returns at once and revalidates
// behind the navigation, where a plain `fetchQuery` would block on the stale refetch.

// The locale is named on the request, not left to `applyRequestContext`, so a warm-up for the
// boot locale fetches the `webUrl`s its key promises even before i18next has moved to it.
const getRegions = (locale: string): Promise<RegionNode[]> =>
  readAllPages('regions', async (page) => {
    const { docs, totalPages } = validateSDKResponse(
      await sdk.find({
        collection: 'regions',
        depth: 0,
        limit: CLIENT_PAGE_LIMIT,
        page,
        locale: locale as Parameters<typeof sdk.find>[0]['locale'],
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
 * `name` and `subtitle` carry no locale, but every node's `webUrl` names the owner's page in the
 * language the request asked for (sydevs/SahajCloud#1391), so the key carries the locale and the
 * fetcher names it. Every screen that OBSERVES the tree reads `useRegions`
 * (`hooks/use-regions.ts`), which holds that pairing once.
 * It is declared here and re-exported from `config/api/index.ts`, because that module imports this one.
 */
export const regionsQuery = (locale: string) => ({
  queryKey: ['regions', locale] as const,
  queryFn: () => getRegions(locale),
  staleTime: REGIONS_STALE_TIME,
  // Pinned because the 5-minute default is SHORTER than the stale window above: the tree would be
  // evicted while still nominally fresh, and every navigation after an idle gap would re-read the
  // whole of `/regions`. ⚠ The pin belongs in the contract, never in a reader — React Query keeps
  // the longest `gcTime` any writer of a key has stated.
  gcTime: WHOLESALE_GC_TIME,
  // ⚠ Holds the tree across the language switch `AppShell`'s own boot performs: without it every
  // name, breadcrumb and ancestry blanks for a whole walk, and `useRegionMatcher` answers
  // `undefined`, which `matchesFilters` reads as no region restriction.
  placeholderData: keepPreviousData,
})

// `retry: false` is deliberate and stays out of the contract: this loader is awaited from inside a
// query that already retries, so a retry here would multiply — one failing region open could send
// four feed requests where `MAX_QUERY_RETRIES` promised two.
// The locale is the caller's, never ambient: it must be the one its own key names (#694).
const loadRegions = (locale: string): Promise<RegionNode[]> =>
  queryClient.ensureQueryData({
    ...regionsQuery(locale),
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

/** A country's or state's outline, or null where it has none. */
const loadRegionShape = (node: RegionNode): Promise<RegionShape | null> =>
  node.level === 'country' || node.level === 'region'
    ? queryClient
        .ensureQueryData({ ...regionShapeQuery(node.id), retry: false, revalidateIfStale: true })
        // Every page works without one: a country's then frames by its classes.
        .catch((error: unknown) => {
          reportInternalError(error, `region ${node.id} shape`)

          return null
        })
    : Promise.resolve(null)

// ── GeoJSON feed (geometry, counts and the locale's text) ──────────────────────

// The locale is named on the request, not left to `applyRequestContext`, so a warm-up for the
// boot locale fetches the text its key promises even before i18next has moved to it.
const getGeojson = async (locale: string): Promise<Geojson> => {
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
        locale,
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
 * The feed's query contract. `title` and the address text come back in the request's locale, so
 * the key carries the locale and a language switch refetches the whole feed.
 *
 * Several screens read it CACHE-ONLY (`enabled: false`). A mismatched key would not throw — it
 * would silently miss with every check still passing, so the key has exactly one definition,
 * declared here and re-exported from `config/api/index.ts`, which imports this module.
 *
 * ⚠ `keepPreviousData` keeps the map drawn across a language switch: the clustering `<Source>`
 * renders only while it holds features, so an undefined gap unmounts every pin and redraws it a
 * whole feed later, the previous locale's titles standing for one fetch.
 */
export const geojsonQuery = (locale: string) => ({
  queryKey: ['geojson', locale] as const,
  queryFn: () => getGeojson(locale),
  staleTime: GEOJSON_STALE_TIME,
  gcTime: WHOLESALE_GC_TIME,
  placeholderData: keepPreviousData,
})

// The hierarchy fetchers and the events fetchers all need the same feed.
// This reads the feed through the shared React Query cache, under the same key the map uses.
// So the app fetches and parses the feed once per stale window, not on every navigation.
// The locale is the caller's, for the reason `loadRegions` above carries.
const loadGeojson = (locale: string): Promise<Geojson> =>
  queryClient.ensureQueryData({
    ...geojsonQuery(locale),
    retry: false,
    revalidateIfStale: true,
  })

// A feature paired with its region ancestry, kept compatible with `GeoEvent` so the hierarchy
// helpers can aggregate over it. `feature` stays attached for building the event list, and
// `ancestry` names the chain on every surface that lists the class.
type IndexedFeature = GeoEvent & { feature: GeoFeature; ancestry: PlaceAncestor[] }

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
    ancestry: placeAncestry(regions, feature.properties.region.id),
  }))

// React Query returns the region tree and the feed with a stable reference until a refetch
// replaces them, so memoizing on those references saves an O(regions) plus O(features) re-index on
// every read. A refetch swaps the reference and the memo recomputes on the next one.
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

// A missing title falls back to an empty string, so a data gap cannot fail the parse, and the
// route falls back to a flat `/id` only where the feed's canonical `webPath` is absent.
// The ancestry is joined after the parse, so every row shares the feed memo's arrays rather than a
// copy per row: it is built here, never read from SahajCloud.
const toSlim = ({ feature, ancestry }: IndexedFeature, from?: Position): EventSlim => ({
  ...EventSlimSchema.parse({
    ...feature.properties,
    title: feature.properties.title ?? '',
    path: safePath(feature.properties.webPath) ?? `/${feature.properties.id}`,
    distance: from && feature.geometry ? distanceKm(from, feature.geometry.coordinates) : undefined,
  }),
  ancestry,
})

// ── Region-tree derivation (routes, ISO code, list items) ───────────────────────

// The server computes the canonical route, `webPath`; this falls back to a flat `/slug`.
// Exported so the live-preview controller reuses the same derivation (issue #40).
//
// The fallback is guarded too, not only `webPath`: `slug` is an unconstrained server string, so a
// slug of `/evil.com` makes `//evil.com`, which react-router renders as a plain anchor and a click
// sends the host page's own tab to that foreign origin.
// The risk predates issue #89, which also puts this route on the error screen — the one screen a
// lost viewer scans for something to press. `'/'` is the last resort: always safe, always there.
export const regionRoute = (node: RegionNode): string =>
  safePath(node.webPath) ?? safePath(`/${node.slug}`) ?? '/'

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
// A country card shows no event title.
const getCountries = async (filters?: EventFilters): Promise<RegionListItem[]> => {
  // `countriesQuery` keys no locale, and a `RegionListItem` carries no `webUrl`, so the active
  // language is what this list may read. `warmCaches` guards its prefetch on the same equality.
  const locale = activeLocale()
  const [regions, geojson] = await Promise.all([loadRegions(locale), loadGeojson(locale)])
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
 * It is declared here and re-exported from `config/api/index.ts`, because that module imports this one.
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
  // A count carries no language, so its key names none and the active one is what it may read.
  const locale = activeLocale()
  const [regions, geojson] = await Promise.all([loadRegions(locale), loadGeojson(locale)])
  const events = visibleFeatures(indexedFeed(regions, geojson).events, regions, filters)

  return events.filter((event) => isOnline(event.feature.properties)).length
}

// One fetcher for every region level. Parent levels, `country` and `region`, list their child
// regions as cards; leaf levels, `city` and `venue`, list their located events instead, and every
// level rolls up the placeless online events under it.
const getRegion = async (slug: string, locale: string, filters?: EventFilters): Promise<Region> => {
  const [regions, geojson] = await Promise.all([loadRegions(locale), loadGeojson(locale)])
  const { index, events } = indexedFeed(regions, geojson)
  const node = index.bySlug.get(slug)

  if (!node) throw atlasError('not-found', `Region not found: ${slug}`)
  // Started for every country and state, so a state's is under way before the map draws it.
  const shape = loadRegionShape(node)

  // A region with no events under it, located or online, still resolves, and the view renders
  // `EmptyEventList`: a retry would fail the same way, and an empty region is not a wrong turn
  // (issue #89). `getCountries` still hides 0-event countries from the home list, so a viewer
  // reaches this state only by a direct link or a region whose events have all ended.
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
    const slim = toSlim(indexed)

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
    countryCode: countryCodeOf(node),
    // This total counts located events plus online events.
    // So a subtree holding only online events still renders.
    eventCount,
    bounds,
    // Awaited only where the camera fits it (`regionFrame`), so it never holds up a state's classes.
    shape: node.level === 'country' || !bounds ? await shape : null,
    center: bounds ? centerOfBounds(bounds) : null,
    searchArea: searchAreaOf(node, index),
    path,
    parentPath: parentOf(path),
    webUrl: node.webUrl,
    subregions,
    singleEventPath: loneClass,
    // Located events directly under this region: its own, for a leaf; a parent usually has none,
    // since a viewer reaches a child's through the child's card. Feed order otherwise, with
    // unverified listings moved to the end in two passes, so the order inside each group survives.
    // `onlineEvents` below keeps its soonest-first ranking, which a partition would override.
    events: [
      ...directEvents.filter((event) => !isUnverified(event)),
      ...directEvents.filter(isUnverified),
    ],
    // These are placeless online events under the region, ordered by soonest next occurrence.
    onlineEvents: online.map(nest).sort(byNextOccurrence),
  })
}

// ── Filtered feed (shared by the events list + the calendar) ─────────────────────

// This returns the feed's indexed features that pass the applied filters, through the SAME
// `visibleFeatures` cut that the map, the browse lists and the counts share.
// This keeps `getEvents` and `getCalendarEvents` on exactly one predicate.
const filteredFeed = async (filters: EventFilters, locale: string): Promise<IndexedFeature[]> => {
  const [geojson, regions] = await Promise.all([loadGeojson(locale), loadRegions(locale)])

  return visibleFeatures(indexedFeed(regions, geojson).events, regions, filters)
}

// ── Events near a point (from the feed, sorted by distance) ─────────────────────

const getEvents = async (
  latitude: number,
  longitude: number,
  filters: EventFilters,
  locale: string,
): Promise<EventSlim[]> => {
  const events = await filteredFeed(filters, locale)
  const from: Position = [longitude, latitude]

  // The WHOLE matching set, ranked by distance, with no cap: a nearest-50 slice truncated the pool
  // BEFORE the client sorted it, so match #51 was permanently unreachable. Paging is a render
  // budget, not a network one (`revealRows`). `byDistance` guards the comparator — two distanceless
  // online events subtract to `Infinity - Infinity`, a `NaN` an inline comparator reads as valid.
  return events.map((event) => toSlim(event, from)).sort(byDistance)
}

// ── Calendar source events (the whole filtered set, for occurrence expansion) ────

// Every event matching the filters, shaped for `CalendarView`'s occurrence expansion: not ranked
// by distance and uncapped, since a calendar shows the whole matching set, online ones included.
// The client expands each event's `upcomingDates` into per-occurrence entries.
const getCalendarEvents = async (
  filters: EventFilters,
  locale: string,
): Promise<CalendarSourceEvent[]> => {
  const events = await filteredFeed(filters, locale)

  return events.map(({ feature: { properties }, ancestry }) => ({
    id: properties.id,
    title: properties.title ?? '',
    path: safePath(properties.webPath) ?? `/${properties.id}`,
    eventType: properties.eventType,
    schedule: properties.schedule,
    address: properties.address,
    region: properties.region,
    inactive: properties.inactive,
    ancestry,
  }))
}

// ── Single event detail ─────────────────────────────────────────────────────────

/**
 * This shapes a parsed event document into the view-model `Event` type.
 * It resolves image URLs at the data boundary.
 * SahajCloud serves relative URLs in dev. A null url means a file-less image, and it stays null so the UI skips it.
 * It also derives a safe `path` value from `webPath`, and, given the region tree, the class's
 * `ancestry`, which names its state and country.
 * This function is exported so live preview in issue #40 reuses the same shaping.
 * Live preview applies this shaping to documents pushed over the postMessage stream, not only to fetched ones.
 */
export const shapeEventDoc = (event: EventDoc, regions: RegionNode[] | undefined): Event => ({
  ...event,
  images: event.images.map((image) =>
    image.url ? { ...image, url: resolveImageUrl(image.url) } : image,
  ),
  path: safePath(event.webPath) ?? `/${event.id}`,
  ancestry:
    regions && event.region ? placeAncestry(indexRegions(regions), event.region.id) : undefined,
})

const getEventDoc = async (id: number, locale: string): Promise<EventDoc> => {
  // This call sets no `disableErrors` option.
  // So a missing or failed read throws to the ErrorBoundary, the same way the old axios 404 did.
  // `validateSDKResponse` also narrows away the nullable return type.
  const doc = validateSDKResponse(
    await sdk.findByID({
      collection: 'events',
      id,
      depth: 1,
      locale: locale as Parameters<typeof sdk.findByID>[0]['locale'],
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
        translationFallback: true,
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
const getEvent = async (id: number, locale: string): Promise<Event> => {
  const [doc, regions] = await Promise.all([
    getEventDoc(id, locale),
    // A failed read costs the page only its state and country.
    loadRegions(locale).catch((error: unknown) => {
      reportInternalError(error, 'regions for an event')

      return undefined
    }),
  ])

  return shapeEventDoc(doc, regions)
}

// ── Widget bootstrap (client config + atlas-wide defaults) ───────────────────────

const getClient = async () => {
  // Raw `request`, not `sdk.me()`: SahajCloud requires an explicit `select` on every client read
  // and the bare `sdk.me()` sends no `select`, `populate` or `depth`. The trade-off is that this
  // one `select` is type-checked by nothing — the endpoint is not a typed collection read, so only
  // the runtime gate holds it.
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
      // No `webUrl`: it follows the request's `?locale=`, and this record is cached per API key
      // for the session. The home region's canonical comes off the locale-keyed tree instead
      // (`CountriesView`).
      populate: { regions: { slug: true, name: true, level: true, webPath: true } },
    },
  })

  if (!user) throw atlasError('config', 'Not authenticated as an Atlas client')

  return ClientSchema.parse(user)
}

// ── UI copy and the language set (issue #198) ────────────────────────────────────

// The translation groups the widget renders — the top-level groups of the key declaration,
// `config/translations/schema.json`. `emails`, `event.auto_title` and `seo` are deliberately
// absent: each holds copy SahajCloud's own server reads, so asking for them would ship a registrant
// email template into a public bundle for nothing.
//
// ⚠ **Spelled out, not derived, and exported so a spec can hold the two together.** The SDK
// type-checks a `select` against the generated CMS types, which needs these `true` literals — an
// object composed at runtime widens to `Record<string, unknown>` and the check is gone, so
// `src/config/translations.test.ts` pins this list against the declaration, `event`'s groups too.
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
 * The authored report-issue form named on `sy-atlas-config` (issue #216).
 *
 * ⚠ **The `select` must never name `recipient` or `client`.** `recipient` is a relationship to a
 * manager, so a populated read hands a person's name and address to every browser on every host
 * page. SahajCloud locks the field against client reads (SahajCloud#813); this list is our half.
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

// ONE locale's bundle, naming the locale explicitly. This is why `applyRequestContext` fills
// `?locale=` only when absent: it is the one request whose locale is not the active UI language —
// fetching `fr` while the widget still shows English is how the widget gets to French at all.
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
 * These two contracts live beside their fetchers because `config/api/index.ts` imports this
 * module, so declaring them there would close a cycle; that module re-exports the three
 * wholesale caches only.
 *
 * Both windows match the region tree's: operator-set copy on a human editing cadence, not event
 * data.
 *
 * `retryOnMount: false` matters here and nowhere else. A failed translations read must not re-fire
 * on every remount of every component that reads a string — the widget already renders in English
 * when a bundle does not arrive (`applyLocale`).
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

// Warms the region tree and the feed in parallel with the client bootstrap, which the app suspends
// on (`clients/me`) and which would otherwise serialize every map and hierarchy read behind it.
// ⚠ The locale is required, not defaulted: `AppShell` resolves the UI locale only after that read,
// so the caller passes the boot's own (`bootLocale`), and `activeLocale()` would warm a second key.
const warmCaches = (locale: string): void => {
  // Best-effort and idempotent: React Query merges in-flight fetches for one key, and a swallowed
  // failure resurfaces at the real read's ErrorBoundary rather than as an unhandled rejection.
  void queryClient.prefetchQuery(geojsonQuery(locale)).catch(() => {})
  void queryClient.prefetchQuery(regionsQuery(locale)).catch(() => {})
  // The unfiltered root list derives from those two with no request of its own. Cold, the root
  // drawer suspends as the app's boundary reveals, and React 19 holds each fallback for at least
  // 300 ms, so a boot would pay that hold twice. It reads the ACTIVE language's feed and tree, so
  // starting it while i18next still says English would fetch a second, English pair for a French boot.
  if (locale === activeLocale()) void queryClient.prefetchQuery(countriesQuery()).catch(() => {})
}

/**
 * These two warm the boot reads that decide what the viewer READS. They run beside `clients/me`,
 * from `App`'s mount effect and, in path mode, from `PathBoot`: PR #168 measured the difference —
 * warmed in parallel the config settled 1 ms after `clients/me`, serialized behind it the language
 * flipped in front of the viewer. Best-effort and idempotent, like `warmCaches`.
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
