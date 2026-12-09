import type {
  FeatureTypes,
  GeocodingCore,
  GeocodingFeature,
  GeocodingFeatureContextComponent,
  GeocodingResponse,
  SearchBoxSuggestion,
} from '@mapbox/search-js-core'
import type { BBox } from 'geojson'

import { isoCountryCode } from '@/lib/shape'

/**
 * The ISO alpha-2 country a geocoded feature sits in, or `undefined` when the
 * result carries none (an ocean, a hand-built feature).
 *
 * Mapbox Geocoding v6 puts the code on `properties.context.country.country_code`
 * for *every* level — a country-level result's own context describes itself — so
 * one read covers both "searched a country" and "searched a town in one".
 *
 * The country context is widened locally rather than the vendor type app-wide:
 * `GeocodingFeatureContextComponent` declares only `mapbox_id`/`name`/`wikidata_id`,
 * even though the API documents (and returns) `country_code`/`country_code_alpha_3`
 * on the country component. It has to be an *intersection* rather than a bare
 * `{ country_code?: string }` — the two share no declared property, so TS rejects the
 * assignment outright. This is optional-chained because it is remote data. The vendor
 * types mark `properties`/`context` required, but a shape change should not throw out
 * of a search callback, and `isoCountryCode` validates whatever does come back.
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
 * ⚠ **It never throws, and a missing access token answers `null` too.** Both lookups below run
 * where a failure may cost their own answer and nothing else — the suggestion list a visitor is
 * typing into, and the place name a device fix is given — so neither has a rejection to handle.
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
 * The place a `[longitude, latitude]` sits in — the same `GeocodingFeature` the search field
 * hands `onRetrieve`, so a device fix can name where it is in exactly the terms a typed search
 * does.
 *
 * A browser `GeolocationPosition` carries only coordinates. Without this, "find my location"
 * leaves the search field blank over its own results and writes no `?cc`, which is what
 * `useCountrySite` reads to offer a country's own website when it lists no classes, and what
 * `revealRows` reads to stop ranking foreign classes ahead of reachable domestic ones.
 *
 * **A failure costs a place name and a country code, not the feature.** It runs after a
 * navigation has already happened, with the results on screen ranked by distance from the fix.
 *
 * No CSP consequence: `api.mapbox.com` is already in the documented `connect-src`, because the
 * forward geocoder behind the search field calls the same host.
 *
 * **Deliberately not a `permanent` lookup.** Nothing it answers reaches a row SahajCloud stores,
 * so Mapbox's storage terms never apply.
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
 * storable street address, and this feature is dropped (`docs/rules/mapbox.md`) — bar its point,
 * which `buildingPoint` fetches by its id.
 */
export type BuildingFeature = GeocodingFeature & {
  syBuilding: true
  /** Search Box's own id, which `buildingPoint` retrieves the building's point by. */
  syRetrieve?: string
  /** Where it stands, for checking a street answer against: never stored. */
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
 * ⚠ The geocoder AWAITS this search before it renders anything, its own street addresses
 * included, and it has already hidden its spinner by then — so a Search Box request that hangs
 * withholds the field's real answer silently and for as long as it hangs. The budget is what
 * makes "a Search Box outage must not take the venue field down with it" true of a stall and not
 * only of an error.
 */
const BUILDING_BUDGET_MS = 1500

/**
 * The feature the list draws. `full_address` is both what the geocoder writes into the input on a
 * pick and the text the storable lookup is run on. The building's own id rides outside
 * `properties`, so nothing reading a feature's properties can take it for a stored id.
 *
 * The cast is the vendor type's price: `GeocodingFeature` declares a dozen properties the API
 * fills and a suggestion of ours has no honest value for, and only the three below are ever read.
 */
const buildingFeature = (suggestion: {
  mapbox_id?: string
  name: string
  place_formatted: string
  full_address: string
  address?: string
  context?: { place?: { name?: string } }
}): BuildingFeature =>
  ({
    syBuilding: true,
    ...(suggestion.mapbox_id ? { syRetrieve: suggestion.mapbox_id } : {}),
    ...(suggestion.address && suggestion.context?.place?.name
      ? { syStreet: { street: suggestion.address, town: suggestion.context.place.name } }
      : {}),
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
  }) as unknown as BuildingFeature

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
 * Where a picked building actually stands, from Search Box's retrieve, or `null`.
 *
 * Geocoding places a building only as well as its street address does: Croydon Town Hall, which
 * Mapbox gives no house number, landed 75m off on Katharine Street's own point, and the nearest
 * numbered address was 72m off. Search Box has the building itself.
 *
 * ⚠ **Storing this point goes against Mapbox's terms**, which allow storing nothing a Search Box
 * request answered. The owner chose it knowingly (#601) for a pin on the building rather than
 * near it. shortcut: Search Box coordinates are stored for a picked building; replace them with a
 * storable source before Mapbox audits or questions the account — #634 holds the
 * options.
 *
 * In the visitor's session, so the suggest-and-retrieve bills as the one session it is. Never
 * rejects and never outlasts `BUILDING_BUDGET_MS`: without it the pick keeps Geocoding's point.
 */
export const buildingPoint = async (
  feature: BuildingFeature,
  sessionToken: string,
): Promise<[number, number] | null> => {
  const accessToken = import.meta.env.VITE_MAPBOX_ACCESSTOKEN
  const id = feature.syRetrieve

  if (!accessToken || !id) return null

  return withinBudget(async () => {
    const { SearchBoxCore } = await import('@mapbox/search-js-core')
    // `retrieve` reads the suggestion's id alone.
    const { features } = await new SearchBoxCore({ accessToken }).retrieve(
      { mapbox_id: id } as SearchBoxSuggestion,
      { sessionToken },
    )
    const [longitude, latitude] = features?.[0]?.geometry?.coordinates ?? []

    return Number.isFinite(longitude) && Number.isFinite(latitude)
      ? ([longitude, latitude] as [number, number])
      : null
  }, null)
}

/** A Geocoding answer moved to `point`, keeping every id and every line of its address. */
export const atPoint = (
  feature: GeocodingFeature,
  [longitude, latitude]: [number, number],
): GeocodingFeature => ({
  ...feature,
  geometry: { ...feature.geometry, coordinates: [longitude, latitude] },
  properties: {
    ...feature.properties,
    coordinates: { ...feature.properties?.coordinates, longitude, latitude },
  },
})

/**
 * The storable street address a picked building stands at, or `null` where Geocoding knows none.
 *
 * `permanent` because this answer is the one the flow submits and SahajCloud stores
 * (`docs/rules/mapbox.md`). A numbered address first: without `types=address` a miss would
 * answer the building's town, and the flow would store a town as an address.
 *
 * Then the street itself, for a building Mapbox places on a street with no house number —
 * "Croydon Town Hall" is "Katharine St, Croydon" (owner decision, #601). Its point is the street's,
 * not the building's, so it is taken only where it is plainly the same street in the same town:
 * the second answer for that hall was "Croydon Road, Wallington".
 */
export const buildingStreetAddress = async (
  feature: BuildingFeature,
  { locale, country }: GeocodeScope,
): Promise<GeocodingFeature | null> => {
  const query = feature.properties?.full_address

  if (!query) return null

  const lookup = (types: FeatureTypes[]) => (core: GeocodingCore) =>
    core.forward(query, {
      language: locale,
      limit: types.includes('street') ? STREET_CANDIDATES : 1,
      permanent: true,
      types: new Set<FeatureTypes>(types),
      ...(country ? { country } : {}),
    })

  const address = await firstFeature(lookup(['address']))

  if (address || !feature.syStreet) return address

  return firstFeature(lookup(['street']), (candidate) =>
    sameStreet(candidate, feature.syStreet as NonNullable<BuildingFeature['syStreet']>),
  )
}

// Enough to reach the right street when a near-miss in another town ranks above it.
const STREET_CANDIDATES = 5

const folded = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()

/**
 * Whether a Geocoding street is the one a building's address names: in the same town, and named
 * by the same first word. The word, not the whole name, because the two APIs abbreviate apart —
 * "Katharine St" against "Katharine Street".
 */
export const sameStreet = (
  candidate: GeocodingFeature,
  { street, town }: { street: string; town: string },
) => {
  const word = folded(street)
    .split(/[^\p{L}\p{N}]+/u)
    .find((part) => part.length > 2 && !/^\d/.test(part))
  const place = candidate.properties?.context?.place?.name

  return (
    !!word &&
    !!place &&
    folded(place) === folded(town) &&
    folded(candidate.properties?.name ?? '').includes(word)
  )
}
