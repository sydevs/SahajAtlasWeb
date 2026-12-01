import { type RegionTreeNode, indexRegions, subtreeIds } from './hierarchy'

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
 * Guarding the shape here means a malformed value — an un-migrated region slug, a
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
 * What the place behind a region SLUG is called, for a surface holding a slug where another
 * holds the place itself: `placeName`'s answer, then the slug read as a country code, then the
 * slug made readable.
 *
 * `place` is what the region tree says about that slug, passed in because the tree is fetched.
 * Four surfaces named a slug for themselves and each stopped a rung short — the chips and the
 * scope pill fell through to the raw slug, the Where button and the calendar's title to nothing,
 * and none of the four reached the visitor's own language for a country (#572).
 *
 * ⚠ **Only a COUNTRY's slug is a country code**, which is why the level decides and not the
 * slug's shape, on the code rung as well as the name one. Slugs are unique across the whole
 * tree rather than per level, so a two-letter slug further down is a namesake: a city `as` is
 * not American Samoa, and `name` is nullish, so a tree that names nothing would otherwise still
 * title it "AS". `countryHasPrograms` guards the same hazard with the same test.
 */
export const slugPlaceName = (
  slug: string,
  place: { level?: string | null; name?: string | null } | undefined,
  countryName: ((code: string) => string | undefined) | undefined,
): string => {
  // An unloaded slug carries no level, and "GB" is still the better stand-in there.
  const mayBeCountry = !place?.level || place.level === 'country'

  return (
    placeName(
      { countryCode: place?.level === 'country' ? slug : undefined, name: place?.name },
      countryName,
    ) ??
    (mayBeCountry ? isoCountryCode(slug) : undefined) ??
    readableSlug(slug)
  )
}

/**
 * The query whose search inside `country` came back empty, so the place search dropped the
 * country and repeated itself worldwide.
 */
export type ReleasedScope = { country: string; query: string }

/**
 * Which country a place search restricts itself to: the one being looked at, unless this exact
 * query already came back empty inside it.
 *
 * The release has to carry the query that earned it. An unkeyed release holds for the field's
 * whole life, and Mapbox ranks Hampstead, Quebec above Hampstead, London once no country is
 * given — so one typo would undo the country scope for every later search in that field.
 */
export const searchCountryScope = (
  country: string | undefined,
  query: string,
  released: ReleasedScope | undefined,
): string | undefined =>
  released && released.country === country && released.query === query ? undefined : country

/**
 * The minimal region-tree shape the country lookup needs — `RegionTreeNode` plus the
 * `level` the slug match is qualified by. Structural (not `RegionNode`) to keep this
 * module free of the entity types, like `hierarchy.ts`.
 */
export type CountryTreeNode = RegionTreeNode & { level: string }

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
 * Country slugs *are* lowercase ISO codes post-SahajCloud#556, so the country node
 * is found by slug and the test is a subtree membership check over the wholesale
 * `['regions']` tree — an event pinned to a city or venue several levels down still
 * counts as one of its country's programs.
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
  const index = indexRegions(regions)
  const country = index.bySlug.get(countryCode.toLowerCase())

  // A country absent from the tree has no programs by definition. That is
  // exactly the case the offer exists to catch. `level` qualifies the match
  // because slugs are unique across the whole tree, not per level. Without
  // it, a two-letter slug at any level (a city `as`) would answer for its
  // namesake country (American Samoa).
  if (country?.level !== 'country') return false

  const subtree = subtreeIds(index, country.id)

  return features.some((feature) => subtree.has(feature.properties.region.id))
}
