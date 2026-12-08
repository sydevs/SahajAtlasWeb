import { type RegionTreeNode, indexRegions, subtreeIds } from './hierarchy'
import { safeDecode } from './path'

/**
 * Countries: the one canonical ISO alpha-2 form, and "does this country list any
 * programs at all?" — the filter-independent question behind the country-website
 * offer (issue #82). A search that empties because a country simply has nothing is a
 * different state from one the filters or the distance cap emptied, and only the
 * first should offer a way out to the country's own site.
 */

/**
 * A country code normalized to the app's canonical form: **uppercase** alpha-2, or
 * `undefined` for anything else.
 *
 * Upper is canonical because `Intl.DisplayNames({ type: 'region' })` is
 * case-sensitive — `.of('gb')` echoes back `"gb"` while `.of('GB')` resolves
 * "United Kingdom". Callers needing lower (`CircleFlag`, a region slug) lowercase it
 * at the call site.
 *
 * Guarding the shape here means a malformed value — a hand-entered `isoCode`, a
 * hand-typed `?cc=USA` — yields no country rather than throwing downstream in
 * `Intl.DisplayNames` / `CircleFlag`. Shared by the region tree's `countryCodeOf`
 * (src/config/api/fetch.ts), the searched-country reader, and the IP guess.
 */
export const isoCountryCode = (value: string | null | undefined): string | undefined =>
  typeof value === 'string' && /^[A-Za-z]{2}$/.test(value) ? value.toUpperCase() : undefined

/**
 * What a place is CALLED on screen: a country by its name in the visitor's language, every
 * other place by the name its own data gives it. A page, the chrome standing in for it while it
 * loads, the Back button and the country list each resolved this for themselves, so one could
 * read "United Kingdom" where another read "GB".
 *
 * `countryName` is the lookup, passed in, because this module stays free of `Intl` and of React.
 * A malformed code never reaches it: `isoCountryCode` guards the shape.
 */
export const placeName = (
  place: { countryCode?: string | null; name?: string | null } | undefined,
  countryName: ((code: string) => string | undefined) | undefined,
): string | undefined => {
  const code = isoCountryCode(place?.countryCode)

  return (code ? countryName?.(code) : undefined) || place?.name || undefined
}

// A slug no cache names, made readable, so a person never reads a raw slug: "united-kingdom"
// reads "United Kingdom".
const readableSlug = (slug: string): string =>
  slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(' ')

/**
 * The least any surface needs to name a place: what the region tree says about it. Declared once
 * here because `NavNaming.regionNode` answers it and `slugPlaceName` takes it, and two copies of
 * the shape had to gain `isoCode` in lockstep.
 */
export type NamedPlace = { level?: string | null; name?: string | null; isoCode?: string | null }

/**
 * A place's country code: a country's own `isoCode` (SahajCloud#1360), never its slug, and
 * nothing for every other level.
 *
 * ⚠ The level is half the question, not a caller's precondition. Slugs are unique across the
 * whole tree rather than per level, so a two-letter slug further down is a namesake — a city `as`
 * is not American Samoa — and `isoCode` names a state as well as a country (`IN-MH`).
 */
export const countryCodeOf = (
  node: Pick<NamedPlace, 'isoCode' | 'level'> | undefined,
): string | undefined => (node?.level === 'country' ? isoCountryCode(node.isoCode) : undefined)

/**
 * What the place behind a region SLUG is called, for a surface holding a slug where another
 * holds the place itself: `placeName`'s answer, then a country's code, then the slug made
 * readable.
 *
 * `place` is what the region tree says about that slug, passed in because the tree is fetched.
 * Four surfaces named a slug for themselves and each stopped a rung short — the chips and the
 * scope pill fell through to the raw slug, the Where button and the calendar's title to nothing,
 * and none of the four reached the visitor's own language for a country (#572).
 *
 * A country is named by its own `isoCode` (SahajCloud#1360), never its slug, and a country the
 * tree names nothing else for reads as that code. Only a slug the tree has not placed yet stands
 * in as its own capitals, since "GB" reads better than "Gb" until it arrives. ⚠ Slugs are unique
 * across the whole tree rather than per level, so a two-letter slug further down is a namesake: a
 * city `as` keeps "As", and the level decides.
 */
export const slugPlaceName = (
  slug: string,
  place: NamedPlace | undefined,
  countryName: ((code: string) => string | undefined) | undefined,
): string => {
  const code = countryCodeOf(place)

  return (
    placeName({ countryCode: code, name: place?.name }, countryName) ??
    (place?.level ? code : isoCountryCode(slug)) ??
    readableSlug(slug)
  )
}

/** `[west, south, east, north]` — `Bounds`, restated so this module stays free of the entity types. */
type Box = [number, number, number, number]

/** A place page's own extent, which the place search narrows to there. */
export type SearchArea = { name: string; bounds: Box }

/** The minimal node shape `searchAreaOf` reads: `RegionNode`'s level, name and SahajCloud `bbox`. */
export type AreaNode = RegionTreeNode & {
  level: string
  name?: string | null
  bbox?: Box | null
}

/**
 * What a place page's search narrows to: a state's or city's own box, and a venue's city's, since
 * a venue's own extent is a building. None for a country, which the country scope already covers,
 * nor where SahajCloud holds no box. ⚠ Nor for a box over the antimeridian, whose west exceeds its
 * east: Geocoding refuses it, so that page keeps the country scope.
 */
export const searchAreaOf = <T extends AreaNode>(
  node: T,
  index: { byId: Map<number, T> },
): SearchArea | null => {
  const place = node.level === 'venue' ? index.byId.get(node.parent ?? Number.NaN) : node

  if (!place?.bbox || place.level === 'country' || place.level === 'venue') return null
  if (place.bbox[0] > place.bbox[2]) return null

  return { name: place.name ?? place.slug, bounds: place.bbox }
}

/**
 * The query whose search inside `scope` came back empty, so the place search dropped its scope
 * and repeated itself worldwide.
 */
export type ReleasedScope = { scope: string; query: string }

/** What a place search narrows to, and whether this query already widened past it. */
export type PlaceSearchScope = {
  /** Names the scope, for a release to match. None when the search is worldwide anyway. */
  key?: string
  country?: string
  bbox?: Box
  /** This query came back empty inside the scope, so it now searches the world. */
  released: boolean
}

/**
 * Where a place search looks: inside the page's area and its country, else inside the country
 * being looked at — unless this exact query already came back empty there, which searches the
 * world. An area widens straight to the world, not to its country, and the field says so above
 * the wider results (`MapSearch`).
 *
 * The release has to carry the query that earned it. An unkeyed release holds for the field's
 * whole life, and Mapbox ranks Hampstead, Quebec above Hampstead, London once no country is
 * given — so one typo would undo the scope for every later search in that field.
 */
export const placeSearchScope = (
  country: string | undefined,
  area: SearchArea | undefined,
  query: string,
  released: ReleasedScope | undefined,
): PlaceSearchScope => {
  const key = area ? `area:${area.bounds.join(',')}` : country

  if (key && released?.scope === key && released.query === query) return { released: true }

  return { key, country, bbox: area?.bounds, released: false }
}

/**
 * The minimal region-tree shape the country lookups need — `RegionTreeNode` plus its `level` and
 * `isoCode`. Structural (not `RegionNode`) to keep this module free of the entity types, like
 * `hierarchy.ts`.
 */
export type CountryTreeNode = RegionTreeNode & { level: string; isoCode?: string | null }

/**
 * The country a route sits under: the country node whose slug is the route's first segment, or
 * `undefined` on a route no country heads (the root, the search, the calendar). Its code is its
 * `isoCode`, never that slug (SahajCloud#1360).
 */
export const countryOfPath = (
  path: string | null | undefined,
  regions: readonly CountryTreeNode[] | undefined,
): CountryTreeNode | undefined => {
  const slug = path ? safeDecode(path).split('/').filter(Boolean)[0] : undefined

  return slug ? regions?.find((node) => node.level === 'country' && node.slug === slug) : undefined
}

/**
 * The minimal feed-feature shape the check needs: each event's direct region, which
 * the feed always carries (`AgnosticFeedEventSchema.region` is required and
 * non-nullable) — including for online events, which belong to no *place* but are
 * still listed under a region.
 */
export type RegionedFeature = { properties: { region: { id: number } } }

/**
 * Whether any event in `features` falls under `countryCode`'s region subtree.
 *
 * The country node is the one whose `isoCode` is that code (SahajCloud#1360), and the test is a
 * subtree membership check over the wholesale `['regions']` tree — an event pinned to a city or
 * venue several levels down still counts as one of its country's programs.
 *
 * Pass the FULL feed, not a filtered list: the question is whether the country has
 * anything at all, independent of the active filters. Both inputs are required — the
 * "still loading" case belongs to the caller (`useCountrySite`), so a cache miss can
 * never be mistaken here for a confirmed-empty country.
 *
 * Shares the subtree mechanics (`indexRegions` + `subtreeIds`) with
 * `buildRegionMatcher`, but is deliberately not built on it. That function maps an
 * unknown slug to `undefined`, meaning "no region restriction", whose boolean
 * reading would be *has programs*: the exact opposite of what an absent country
 * means here. Keeping them separate means the filter's unknown-slug policy can
 * change without silently redefining "has programs".
 */
export const countryHasPrograms = (
  regions: CountryTreeNode[],
  features: readonly RegionedFeature[],
  countryCode: string,
): boolean => {
  const code = isoCountryCode(countryCode)
  const country = code ? regions.find((node) => countryCodeOf(node) === code) : undefined

  // A country absent from the tree has no programs — the case the offer exists to catch. ⚠ One
  // the tree holds under no code is indistinguishable from it here, so a country with classes and
  // no `isoCode` is offered its own national website instead.
  // shortcut: a code-less country reads as program-less, upgrade when SahajCloud requires a
  // country's isoCode.
  if (!country) return false

  const subtree = subtreeIds(indexRegions(regions), country.id)

  return features.some((feature) => subtree.has(feature.properties.region.id))
}
