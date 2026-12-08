import type { PlaceAncestor, RegionLevel } from '@/types'

import { placeName } from './country'
import { localityName, streetAndCity } from './event'

/** What the place lines read off a class: its address, its region, and the regions above it. */
export type PlacedEvent = {
  address?: {
    venueName?: string | null
    street?: string | null
    postCode?: string | null
    city?: string | null
    country?: string | null
  } | null
  region?: { name?: string | null } | null
  ancestry?: readonly PlaceAncestor[] | null
}

type CountryName = ((code: string) => string | undefined) | undefined

/** Where a class is, part by part. A part the page already names is absent. */
export type PlaceParts = {
  building?: string
  street?: string
  postCode?: string
  town?: string
  state?: string
  country?: string
}

const trimmed = (value?: string | null): string | undefined => value?.trim() || undefined

/**
 * A class's place, part by part. `scope` is the region whose page lists the class: that region and
 * every one above it are left out, since the page already says them. The town is the address's own
 * (`localityName`), left out with its city's region; the state is the nearest region-level
 * ancestor, and a city filed straight under its country has none. The country is named in the
 * visitor's language, from the tree, else from the address's own code.
 */
export const placeParts = (
  event: PlacedEvent,
  countryName: CountryName,
  scope?: number,
): PlaceParts => {
  const chain = event.ancestry ?? []
  const at = scope === undefined ? -1 : chain.findIndex((node) => node.id === scope)
  const named = new Set(at < 0 ? [] : chain.slice(at).map((node) => node.id))
  const nearest = (level: RegionLevel) => chain.find((node) => node.level === level)
  const shown = (node: PlaceAncestor | undefined) => !node || !named.has(node.id)
  const city = nearest('city')
  const state = nearest('region')
  const country = nearest('country')
  const address = event.address

  return {
    building: trimmed(address?.venueName),
    street: trimmed(address?.street),
    postCode: trimmed(address?.postCode),
    town: shown(city) ? localityName(address?.city, city?.name ?? event.region?.name) : undefined,
    state: state && shown(state) ? trimmed(state.name) : undefined,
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

const same = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0

/**
 * Parts joined by commas, each said once: a city-state's town, state and country are one name
 * ("Singapore"), and a street typed with its town ends in it already.
 */
const joinPlace = (parts: (string | undefined)[]): string => {
  const kept: string[] = []

  for (const part of parts) {
    if (!part) continue
    if (kept.some((earlier) => earlier.split(',').some((piece) => same(piece.trim(), part))))
      continue
    kept.push(part)
  }

  return kept.join(', ')
}

/**
 * A list row's place, for triage: the building, else the street, then the town, state and
 * country, less what the page names. A place standing for its town (`hasApproximatePlace`) names
 * no building or street.
 */
export const listPlaceLine = (parts: PlaceParts, approximate: boolean): string => {
  if (approximate) return joinPlace([parts.town, parts.state, parts.country])

  return parts.building
    ? joinPlace([parts.building, parts.town, parts.state, parts.country])
    : joinPlace([streetAndCity(parts.street, parts.town), parts.state, parts.country])
}

/**
 * The class page's full address, scoped to nothing: street, town and postcode, state, country —
 * one line a maps app resolves anywhere, and what Copy and the calendar entry carry. The building
 * and room are lines of their own on the page.
 */
export const fullPlaceLine = (parts: PlaceParts, approximate: boolean): string => {
  if (approximate) return joinPlace([parts.town, parts.state, parts.country])

  const located = [streetAndCity(parts.street, parts.town), parts.postCode]
    .filter(Boolean)
    .join(' ')

  return joinPlace([located, parts.state, parts.country])
}

/**
 * Where an online class is run from: its town and country, less what the page names. Where the
 * page names both, the town stays, since it says whose clock the class keeps.
 */
export const hostedFromPlace = (
  event: PlacedEvent,
  countryName: CountryName,
  scope?: number,
): string | undefined => {
  const parts = placeParts(event, countryName, scope)

  return (
    joinPlace([parts.town, parts.country]) ||
    (scope === undefined ? undefined : placeParts(event, countryName).town)
  )
}
