import type { EventAddress, PlaceAncestor, RegionLevel, RegionNode } from '@/types'
import type { RegionIndex } from './hierarchy'

import { placeName } from './country'
import { foldAccents, localityName, sameName } from './event'
import { ancestorIds } from './hierarchy'

/** What the place lines read off a class: its address, its region, and the regions above it. */
export type PlaceableEvent = {
  address?: Pick<EventAddress, 'venueName' | 'street' | 'postCode' | 'city' | 'country'> | null
  region?: { name?: string | null } | null
  ancestry?: readonly PlaceAncestor[] | null
}

type CountryName = ((code: string) => string | undefined) | undefined

/** Where a class is, part by part. A part left out is absent. */
export type PlaceParts = {
  building?: string
  street?: string
  postCode?: string
  town?: string
  state?: string
  country?: string
}

export type PlaceOptions = {
  /** The region whose page lists the class: it and every region above it are left out. */
  scope?: number
  /** The place stands for its town (`hasApproximatePlace`): no building, street or postcode. */
  approximate?: boolean
}

const chains = new WeakMap<RegionIndex<RegionNode>, Map<number, PlaceAncestor[]>>()

/**
 * A region and every region above it, nearest first, as the place lines name them. One array per
 * region and tree, shared by every class under the region.
 */
export const placeAncestry = (
  index: RegionIndex<RegionNode>,
  regionId: number,
): PlaceAncestor[] => {
  const byRegion = chains.get(index) ?? new Map<number, PlaceAncestor[]>()
  let chain = byRegion.get(regionId)

  if (!chain) {
    chain = ancestorIds(index, regionId).flatMap((id) => {
      const node = index.byId.get(id)

      return node ? [{ id, level: node.level, name: node.name, isoCode: node.isoCode }] : []
    })
    byRegion.set(regionId, chain)
    chains.set(index, byRegion)
  }

  return chain
}

const trimmed = (value?: string | null): string | undefined => value?.trim() || undefined

/**
 * A class's place, part by part. The town is the address's own (`localityName`); the state is the
 * nearest region-level ancestor, so a city filed straight under its country has none. A country
 * is named in the visitor's language.
 */
export const placeParts = (
  event: PlaceableEvent,
  countryName: CountryName,
  { scope, approximate = false }: PlaceOptions = {},
): PlaceParts => {
  const chain = event.ancestry ?? []
  const at = scope === undefined ? -1 : chain.findIndex((node) => node.id === scope)
  const shown = (node?: PlaceAncestor) => !node || at < 0 || chain.indexOf(node) < at
  const nearest = (level: RegionLevel) => chain.find((node) => node.level === level)
  const city = nearest('city')
  const state = nearest('region')
  const country = nearest('country')
  const address = event.address
  const exact = (value?: string | null) => (approximate ? undefined : trimmed(value))
  // The town is named by the address where it has one, and an address's town is always below the
  // page's own place. Lacking one, it is named by the nearest region itself, which the page may
  // be naming already — a class filed straight under a region or country has no city node.
  const named = city ?? (trimmed(address?.city) ? undefined : chain[0])

  return {
    building: exact(address?.venueName),
    street: exact(address?.street),
    postCode: exact(address?.postCode),
    town: shown(named) ? localityName(address?.city, city?.name ?? event.region?.name) : undefined,
    state: shown(state) ? trimmed(state?.name) : undefined,
    country: shown(country)
      ? placeName(
          country
            ? { countryCode: country.isoCode, name: country.name }
            : { countryCode: address?.country },
          countryName,
        )
      : undefined,
  }
}

/**
 * Parts each said once: a city-state's town, state and country are one name ("Singapore"), and a
 * street typed with its town ends in it already ("32 Cejl, Brno").
 */
const unique = (parts: (string | undefined)[]): string[] => {
  const kept: string[] = []

  for (const part of parts) {
    if (!part) continue
    if (kept.some((earlier) => earlier.split(',').some((piece) => sameName(piece.trim(), part))))
      continue
    kept.push(part)
  }

  return kept
}

/** Whether a title already names a place, so a line beside it would say it twice. */
const namesPlace = (title: string | null | undefined, place: string): boolean =>
  foldAccents(title).includes(foldAccents(place))

/**
 * A list row's place, for triage: the building, else the street, then town, state and country.
 *
 * A listing with no title of its own is titled after its building by SahajCloud
 * (`addressPlaceName`), so the row drops a building its own title already names and falls back to
 * the street, rather than printing "Evening Meditation at Quaker Meeting House" twice over.
 */
export const listPlaceLine = (parts: PlaceParts, title?: string | null): string => {
  const building = parts.building && !namesPlace(title, parts.building) ? parts.building : undefined

  return unique([building ?? parts.street, parts.town, parts.state, parts.country]).join(', ')
}

/**
 * The class page's full address: street, town and postcode, state, country — one line a maps app
 * resolves anywhere, and what Copy and the calendar export carry. The building and room are lines
 * of their own on the page.
 */
export const fullPlaceLine = (parts: PlaceParts): string => {
  const located = unique([parts.street, parts.town]).length
  const line = unique([parts.street, parts.town, parts.state, parts.country])

  // Joined after the names are compared, so "Singapore 048616" cannot hide a repeated "Singapore".
  // As typed, even where the street seems to hold it already: a house number can read the same as
  // a postcode, and a coordinator sees a real repeat on the page and fixes it.
  if (parts.postCode && located) line[located - 1] += ` ${parts.postCode}`

  return line.join(', ')
}

/**
 * Where an online class is run from: its town, which says whose clock the class keeps, so no page
 * leaves it out, and its country where the page does not name it.
 */
export const hostedFromPlace = (
  event: PlaceableEvent,
  countryName: CountryName,
  scope?: number,
): string | undefined =>
  unique([
    placeParts(event, countryName).town,
    placeParts(event, countryName, { scope }).country,
  ]).join(', ') || undefined
