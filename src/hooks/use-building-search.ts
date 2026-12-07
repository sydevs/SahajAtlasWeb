import type { GeocodingFeature } from '@mapbox/search-js-core'

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  type GeocodeScope,
  atPoint,
  buildingPoint,
  buildingStreetAddress,
  buildingSuggestions,
  isBuildingFeature,
} from '@/lib/geocode'

type BuildingSearchOptions = {
  proximity?: { lng: number; lat: number }
  /**
   * Called with the storable street address a picked building resolved to, and the building's
   * name, which the visitor picked it by; an ordinary address pick passes no name.
   */
  onSelect: (feature: GeocodingFeature, building?: string) => void
}

/**
 * Finding a venue by the building's name, for a field whose answer SahajCloud stores.
 *
 * Mapbox splits this across two APIs and allows storing only one of them, so this holds both
 * halves together: Search Box suggests the buildings, and a pick is answered by a permanent
 * Geocoding lookup whose result is the only thing passed on. The split, and why it is not
 * negotiable, is `docs/rules/mapbox.md` § "Search Box suggests; only Geocoding is stored".
 *
 * It lives beside the field that submits rather than inside `MapSearch`, which three mounts
 * share: a billable Search Box session opened by the header's place search would be a cost
 * nothing asked for, and the storage rule belongs with the component whose answer is sent.
 */
export function useBuildingSearch({ proximity, onSelect }: BuildingSearchOptions) {
  // The name of a picked building whose street address Geocoding does not know. Nothing is picked
  // then, so the field stays and this says why under it.
  const [noStreetAddress, setNoStreetAddress] = useState<string | null>(null)
  // The language and country the field last searched in, which it hands `suggest`. The pick's
  // own lookup takes them too, so the address stored is worded and scoped like the row it came
  // from — the field resolves this scope and nothing else can.
  const scope = useRef<GeocodeScope>({})
  // Search Box bills per session, so one token covers every keystroke from the first search to
  // the pick that ends it. Minted on that first search, so a visitor who never types opens none.
  const session = useRef<string | undefined>(undefined)
  // Which lookup is the live one. A pick that has been superseded — by a second building, by an
  // ordinary address, or by the field going away — must not answer for the one that replaced it.
  const pick = useRef(0)

  useEffect(
    () => () => {
      pick.current += 1
    },
    [],
  )

  const suggest = async (text: string, within: GeocodeScope) => {
    scope.current = within

    // ⚠ Never let this reject. The geocoder awaits it before rendering any suggestion, so a
    // throw here takes its own street addresses off the list too.
    try {
      if (!session.current) {
        // ⚠ Dynamic, like every other reach for this package: a static import lands in the eager
        // bundle, which `pnpm size` gates. Mapbox mints the id from `Math.random` and `Date.now`,
        // so a host page served over plain http — no secure context, no `crypto.randomUUID` —
        // opens a session like any other.
        const { SessionToken } = await import('@mapbox/search-js-core')

        session.current ??= new SessionToken().id
      }

      return await buildingSuggestions(text, {
        ...within,
        proximity,
        sessionToken: session.current,
      })
    } catch {
      return []
    }
  }

  const select = (feature: GeocodingFeature) => {
    const ticket = (pick.current += 1)

    if (!isBuildingFeature(feature)) return onSelect(feature)

    // The pick's retrieve closes the billable session; the next search opens a new one.
    const token = session.current

    session.current = undefined
    setNoStreetAddress(null)

    // The address is Geocoding's, and the point the building's own (`buildingPoint`).
    void Promise.all([
      buildingStreetAddress(feature, scope.current),
      token ? buildingPoint(feature, token) : null,
    ]).then(([address, point]) => {
      if (ticket !== pick.current) return
      if (!address) return setNoStreetAddress(feature.properties?.name ?? '')

      onSelect(point ? atPoint(address, point) : address, feature.properties?.name || undefined)
    })
  }

  const clearNote = useCallback(() => setNoStreetAddress(null), [])

  return { suggest, select, noStreetAddress, clearNote }
}
