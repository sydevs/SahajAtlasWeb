import type { Bounds, SearchArea } from '@/types'

import { type RegionIndex, type RegionTreeNode, indexRegions, subtreeIds } from './hierarchy'
import { safeDecode } from './path'

/**
 * Countries: the one canonical ISO alpha-2 form, and "does this country list any programs at
 * all?" — the filter-independent question behind the country-website offer (issue #82). A search
 * that empties because a country simply has nothing is a different state from one the filters or
 * the distance cap emptied, and only the first should offer a way out to the country's own site.
 */

/**
 * A country code normalized to the app's canonical form: **uppercase** alpha-2, or `undefined`
 * for anything else.
 *
 * Upper is canonical because `Intl.DisplayNames({ type: 'region' })` is case-sensitive —
 * `.of('gb')` echoes back `"gb"` while `.of('GB')` resolves "United Kingdom". Callers needing
 * lower (`CircleFlag`, a region slug) lowercase it at the call site. Guarding the shape here means
 * a malformed value — a hand-entered `isoCode`, a hand-typed `?cc=USA` — yields no country rather
 * than throwing in `Intl.DisplayNames` or `CircleFlag` downstream of its readers: the region
 * tree's `countryCodeOf` (src/config/api/fetch.ts), the searched-country reader and the IP guess.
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
 * What the place behind a region SLUG is called, for a surface holding a slug where another holds
 * the place itself: `placeName`'s answer, then a country's code, then the slug made readable.
 * `place` is what the fetched region tree says about it. Four surfaces named a slug themselves and
 * each stopped short of the visitor's own language for a country (#572) — the chips and the scope
 * pill at the raw slug, the Where button and the calendar's title at nothing.
 *
 * A country is named by its own `isoCode` (SahajCloud#1360), never its slug. ⚠ Only a slug the
 * tree has not PLACED stands in as its own capitals: slugs are unique tree-wide, not per level, so
 * a two-letter slug further down is a namesake — a city `as` keeps "As".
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

/** The minimal node shape `searchAreaOf` reads: `RegionNode`'s level, name and SahajCloud `bbox`. */
export type AreaNode = RegionTreeNode & {
  level: string
  name?: string | null
  bbox?: Bounds | null
}

/**
 * What a place page's search narrows to: a state's or city's own box, and a venue's city's, since
 * a venue's own extent is a building. None for a country, which the country scope already covers,
 * nor where SahajCloud holds no box. ⚠ Nor for a box over the antimeridian, whose west exceeds its
 * east: Geocoding refuses it, so that page keeps the country scope.
 */
export const searchAreaOf = <T extends AreaNode>(
  node: T,
  index: RegionIndex<T>,
): SearchArea | undefined => {
  const place = node.level === 'venue' ? index.byId.get(node.parent ?? Number.NaN) : node

  if (!place?.bbox || place.level === 'country' || place.level === 'venue') return undefined
  if (place.bbox[0] > place.bbox[2]) return undefined

  return { name: place.name ?? place.slug, bounds: place.bbox }
}

/**
 * The query whose search inside `scope` came back short, so the place search repeated it
 * worldwide (`MapSearch`).
 */
export type ReleasedScope = { scope: string; query: string }

/**
 * Names the scope a place search narrows to, for a release to match: the page's area, else its
 * country. None when the search is worldwide anyway.
 */
export const placeScopeKey = (
  country: string | undefined,
  area: SearchArea | undefined,
): string | undefined => (area ? `area:${area.bounds.join(',')}` : country)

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
 * the feed always carries (`FeedEventSchema.region` is required and
 * non-nullable) — including for online events, which belong to no *place* but are
 * still listed under a region.
 */
export type RegionedFeature = { properties: { region: { id: number } } }

/**
 * Whether any event in `features` falls under the region subtree of the country whose `isoCode` is
 * `countryCode` (SahajCloud#1360). An event pinned several levels down, to a city or a venue,
 * still counts as one of its country's programs.
 *
 * Pass the FULL feed, not a filtered list: the question is whether the country has anything at
 * all, independent of the active filters. Both inputs are required, so "still loading" stays the
 * caller's case (`useCountrySite`) and a cache miss is never read here as a confirmed-empty one.
 *
 * Not built on `buildRegionMatcher`, which shares the subtree mechanics: it maps an unknown slug
 * to "no region restriction", whose boolean reading is *has programs* — the exact opposite.
 */
export const countryHasPrograms = (
  regions: CountryTreeNode[],
  features: readonly RegionedFeature[],
  countryCode: string,
): boolean => {
  const code = isoCountryCode(countryCode)
  const country = code ? regions.find((node) => countryCodeOf(node) === code) : undefined

  // A country absent from the tree has no programs — the case the offer exists to catch. ⚠ One the
  // tree holds under no code is indistinguishable from it here, so a country with classes and no
  // `isoCode` is offered its own national website instead. SahajCloud#1360 refuses only a GEOCODED
  // country with no code and backfilled no row, so this stays reachable.
  // shortcut: a code-less country reads as program-less, upgrade when SahajCloud requires isoCode.
  if (!country) return false

  const subtree = subtreeIds(indexRegions(regions), country.id)

  return features.some((feature) => subtree.has(feature.properties.region.id))
}
