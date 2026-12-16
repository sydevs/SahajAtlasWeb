import type {
  FeatureTypes,
  GeocodingCore,
  GeocodingFeature,
  GeocodingFeatureContextComponent,
  GeocodingResponse,
} from '@mapbox/search-js-core'
import type { BBox } from 'geojson'

import { isoCountryCode } from '@/lib/shape'

/**
 * The ISO alpha-2 country a geocoded feature sits in, or `undefined` (an ocean, a hand-built
 * feature). Geocoding v6 puts the code on `properties.context.country.country_code` at *every*
 * level, but `GeocodingFeatureContextComponent` declares only `mapbox_id`/`name`/`wikidata_id`, so
 * the widening is local and an *intersection* — the two share no declared property.
 */
type CountryContext = GeocodingFeatureContextComponent & { country_code?: string }

export const geocodeCountryCode = (feature: GeocodingFeature): string | undefined => {
  const country: CountryContext | undefined = feature.properties?.context?.country

  return isoCountryCode(country?.country_code)
}

/**
 * A geocoded feature's own bounding box, as the four numbers the `?bbox` wire format carries.
 *
 * The vendor type is `LngLatBoundsLike`, a union that also admits a `LngLatBounds` INSTANCE and a
 * nested corner pair — and the previous inline `bbox.toString()` would have written `[object
 * Object]` or an eight-number string for either, which `parseBounds` then discards in silence,
 * degrading the fit to the centre's pinpoint zoom. Mapbox Geocoding v6 returns the flat array in
 * practice, so this narrows to that and treats anything else as absent.
 */
export const geocodeBounds = (feature: GeocodingFeature): BBox | undefined => {
  const bbox = feature.properties?.bbox

  return Array.isArray(bbox) && bbox.length === 4 && bbox.every(Number.isFinite)
    ? (bbox as BBox)
    : undefined
}

/**
 * The query a Geocoding answer was asked, and whether a place's box or a country bounded it, read
 * off the request `GeocodingCore` stamps on every answer (`url`). Nothing for a request with no
 * query: a typed coordinate, which Mapbox answers by reverse lookup, sending no box.
 */
export const answeredQuery = ({ url }: GeocodingResponse) => {
  const params = url ? new URL(url).searchParams : undefined
  const query = params?.get('q')

  if (!params || query == null) return undefined

  return { query, bounded: params.has('bbox') || params.has('country') }
}

/**
 * One Geocoding lookup's first feature `accept` takes, or `null`.
 *
 * ⚠ **It never throws, and a missing access token answers `null` too** — both lookups below run
 * where a failure costs their own answer and nothing else, so neither has a rejection to handle.
 * The import is dynamic, to keep the SDK out of the eager bundle `pnpm size` gates.
 */
const firstFeature = async (
  call: (core: GeocodingCore) => Promise<GeocodingResponse>,
  accept: (feature: GeocodingFeature) => boolean = () => true,
): Promise<GeocodingFeature | null> => {
  const accessToken = import.meta.env.VITE_MAPBOX_ACCESSTOKEN

  if (!accessToken) return null

  try {
    const { GeocodingCore } = await import('@mapbox/search-js-core')

    return (await call(new GeocodingCore({ accessToken })))?.features?.find(accept) ?? null
  } catch {
    return null
  }
}

/**
 * The place a `[longitude, latitude]` sits in — the same `GeocodingFeature` the search field hands
 * `onRetrieve`, so a device fix names where it is in the terms a typed search does.
 *
 * A browser `GeolocationPosition` carries only coordinates, so without this "find my location"
 * leaves the search field blank over its own results and writes no `?cc` — which `useCountrySite`
 * reads to offer a country's own website, and `revealRows` to stop ranking foreign classes ahead
 * of domestic ones. A failure costs that name and code, not the feature.
 *
 * No CSP consequence: `api.mapbox.com` is already in the documented `connect-src`. **Not a
 * `permanent` lookup** — nothing it answers reaches a stored row, so Mapbox's terms do not apply.
 */
export const reverseGeocode = (
  point: [number, number],
  locale?: string,
): Promise<GeocodingFeature | null> =>
  firstFeature((core) =>
    core.reverse(
      { lng: point[0], lat: point[1] },
      // `place` is the town/city level — the granularity the field's text should read at. A
      // bare reverse call returns the most specific match, which is a street address, and a
      // visitor's doorstep is not something to write into a shareable URL.
      { language: locale, limit: 1, types: new Set<FeatureTypes>(['place']) },
    ),
  )

/**
 * The ids a picked place could be stored under as a region's `mapboxId`: its own, then the town's.
 * A temporary lookup answers the same id a permanent one stores, so these are compared, never kept
 * (`docs/rules/mapbox.md`).
 */
export const geocodeRegionIds = (feature: GeocodingFeature): string[] => {
  const properties = feature.properties
  // A pick of one of these may open the town it sits in, and never anything coarser. The literal
  // is `FeatureTypes` so a typo fails to compile, and the Set is read as `string` because the
  // vendor types `feature_type` as one — asking a `Set<FeatureTypes>` directly does not compile.
  const withinTown: ReadonlySet<string> = new Set<FeatureTypes>([
    'locality',
    'neighborhood',
    'postcode',
  ])
  const town = withinTown.has(properties?.feature_type)
    ? properties?.context?.place?.mapbox_id
    : undefined

  return [properties?.mapbox_id, town].filter((id): id is string => !!id)
}

/**
 * A building offered beside the street addresses, shaped the way the geocoder's own list draws a
 * suggestion: it renders `properties.name` over `properties.place_formatted`, and hands the same
 * object back when one is picked.
 *
 * Geocoding v6 knows no landmarks at all — measured 2026-12-02, `types=address` answers `[]` for
 * "Vancouver Central Library" and `types=poi` is refused as an unknown type — so the names a
 * visitor knows a venue by can only come from the Search Box API. A pick re-asks Geocoding for a
 * storable street address, and this feature is dropped whole (`docs/rules/mapbox.md`).
 */
export type BuildingFeature = GeocodingFeature & {
  syBuilding: true
  /** Where it stands, for checking a Geocoding answer against: never stored. */
  syStreet?: { street: string; town: string }
}

export const isBuildingFeature = (feature: GeocodingFeature): feature is BuildingFeature =>
  (feature as Partial<BuildingFeature>).syBuilding === true

/**
 * How an answer is worded and where it is looked for — the half both lookups below share, and
 * what the field hands a caller's own `suggest`, so one list is not scoped two ways.
 */
export type GeocodeScope = {
  locale?: string
  /** The ISO country the field is searching in, as `MapSearch`'s `scopeFor` resolved it. */
  country?: string
}

type BuildingSearch = GeocodeScope & {
  proximity?: { lng: number; lat: number }
  /** Groups one focus-to-pick into a single billable Search Box session. */
  sessionToken: string
}

// Few enough that the street addresses stay in view under them: the geocoder lists these first,
// and its own answers below them.
const BUILDING_LIMIT = 3

/**
 * How long the buildings may hold the suggestion list up.
 *
 * ⚠ The geocoder AWAITS this search before it renders anything, its own street addresses included,
 * and has already hidden its spinner by then — so a hanging Search Box request withholds the
 * field's real answer silently. The budget makes a Search Box stall survivable, not just an error.
 */
const BUILDING_BUDGET_MS = 1500

/**
 * The feature the list draws: `full_address` is what the geocoder writes into the input on a pick
 * and the text the storable lookup is run on. Nothing else of the Search Box answer survives, its
 * id included, so nothing downstream can take one for a stored id. The cast is the vendor type's
 * price — `GeocodingFeature` declares a dozen properties only the three below ever fill.
 */
const buildingFeature = (suggestion: {
  name: string
  place_formatted: string
  full_address: string
  address?: string
  context?: { place?: { name?: string }; street?: { name?: string } }
}): BuildingFeature => {
  // ⚠ `address` is the building's own name for some buildings — "Balham Library Hall" for a
  // library on Ramsden Road — so the street Mapbox names outright is the one to trust, and the
  // fallback is for a suggestion carrying no street context at all.
  const street = suggestion.context?.street?.name ?? suggestion.address
  const town = suggestion.context?.place?.name

  return {
    syBuilding: true,
    ...(street && town ? { syStreet: { street, town } } : {}),
    type: 'Feature',
    // ⚠ A suggestion carries no coordinates, so this is a placeholder and never a position. The
    // geocoder would fly a bound map to it, which is why a field offering buildings turns the
    // element's own `flyTo` off (`geocoder-dom.ts`). Do not treat it as a point, and do not drop
    // it: the vendor's listbox reads `geometry` on every suggestion.
    geometry: { type: 'Point', coordinates: [0, 0] },
    properties: {
      name: suggestion.name,
      place_formatted: suggestion.place_formatted,
      full_address: suggestion.full_address,
    },
  } as unknown as BuildingFeature
}

/**
 * Buildings matching the typed text, for the geocoder's own suggestion list.
 *
 * ⚠ **Never rejects, and never outlasts `BUILDING_BUDGET_MS`.** The geocoder awaits this inside
 * its own suggest handler and renders nothing until it settles, so a rejection takes the street
 * addresses off the list and a stall withholds them. Both are answered the same way: resolve `[]`
 * and let the addresses through.
 */
export const buildingSuggestions = async (
  text: string,
  { proximity, locale, country, sessionToken }: BuildingSearch,
): Promise<BuildingFeature[]> => {
  const accessToken = import.meta.env.VITE_MAPBOX_ACCESSTOKEN

  if (!accessToken || !text.trim()) return []

  const search = async () => {
    const { SearchBoxCore } = await import('@mapbox/search-js-core')
    const { suggestions } = await new SearchBoxCore({ accessToken }).suggest(text, {
      sessionToken,
      language: locale,
      limit: BUILDING_LIMIT,
      types: 'poi',
      ...(proximity ? { proximity } : {}),
      ...(country ? { country } : {}),
    })

    return (suggestions ?? []).filter((one) => one?.full_address).map(buildingFeature)
  }

  return withinBudget(search, [])
}

/** `work`'s answer, or `fallback` where it rejects or outlasts `BUILDING_BUDGET_MS`. */
const withinBudget = async <T>(work: () => Promise<T>, fallback: T): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    return await Promise.race([
      work(),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), BUILDING_BUDGET_MS)
      }),
    ])
  } catch {
    return fallback
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The storable street address a picked building stands at, or `null` where Geocoding knows none.
 *
 * `permanent` because this answer is the one the flow submits and SahajCloud stores
 * (`docs/rules/mapbox.md`). A numbered address first: without `types=address` a miss would
 * answer the building's town, and the flow would store a town as an address.
 *
 * Then the street itself, for a building Mapbox places on a street with no house number —
 * "Croydon Town Hall" is "Katharine St, Croydon" (owner decision, #601), whose point is the
 * street's, not the building's.
 *
 * ⚠ **Both answers are held against the street the suggestion stands on** (#696).
 */
export const buildingStreetAddress = async (
  feature: BuildingFeature,
  { locale, country }: GeocodeScope,
): Promise<GeocodingFeature | null> => {
  const query = feature.properties?.full_address
  const standing = feature.syStreet

  if (!query) return null

  const lookup = (text: string, type: FeatureTypes) => (core: GeocodingCore) =>
    core.forward(text, {
      language: locale,
      limit: CANDIDATES,
      permanent: true,
      types: new Set<FeatureTypes>([type]),
      ...(country ? { country } : {}),
    })

  const onIt = standing
    ? (candidate: GeocodingFeature) => sameStreet(candidate, standing)
    : undefined
  const address = await firstFeature(lookup(query, 'address'), onIt)

  if (address || !standing) return address

  // The street's own name, since `full_address` carries the building's instead. The rest of that
  // line is `place_formatted`, which already ends in the town, the postcode and the country.
  const line = [standing.street, feature.properties?.place_formatted].filter(Boolean).join(', ')

  return firstFeature(lookup(line, 'street'), onIt)
}

// Enough to reach the right answer when a near-miss elsewhere ranks above it. Mapbox bills a
// forward lookup per request, so asking for five costs what asking for one does.
const CANDIDATES = 5

const folded = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()

/**
 * Whether a Geocoding answer stands on the street a building does: in the same town, and named by
 * the same longest word. One word, not the whole name, because the two APIs abbreviate apart —
 * "Katharine St" against "Katharine Street" — and because an address leads with its number. The
 * longest, because a Romance address leads with its type instead, and "rue" holds for every street
 * in the town.
 */
export const sameStreet = (
  candidate: GeocodingFeature,
  { street, town }: { street: string; town: string },
) => {
  // shortcut: a street whose name word is shorter than its own abbreviated type ("Oak Blvd")
  // still refuses a correct answer; upgrade once one is measured.
  const word = folded(street)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((part) => part.length > 2 && !/^\d/.test(part))
    .reduce((longest, part) => (part.length > longest.length ? part : longest), '')
  // Read as `featureToPlace` reads a town: outside a town Geocoding names the locality and no
  // place, and refusing those would tell the visitor their building has no street address.
  const context = candidate.properties?.context
  const place = context?.place?.name ?? context?.locality?.name

  return (
    !!word &&
    !!place &&
    folded(place) === folded(town) &&
    folded(candidate.properties?.name ?? '').includes(word)
  )
}
