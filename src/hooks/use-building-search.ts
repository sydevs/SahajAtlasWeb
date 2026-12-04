import type { GeocodingFeature } from '@mapbox/search-js-core'

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  type GeocodeScope,
  buildingStreetAddress,
  buildingSuggestions,
  isBuildingFeature,
} from '@/lib/geocode'

type BuildingSearchOptions = {
  proximity?: { lng: number; lat: number }
  /** Called with the storable street address a picked building resolved to. */
  onSelect: (feature: GeocodingFeature) => void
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
  // A picked building whose street address Geocoding does not know. Nothing is picked then, so
  // the field stays and this says why under it.
  const [noStreetAddress, setNoStreetAddress] = useState(false)
  const latest = useRef({ proximity, onSelect })

  latest.current = { proximity, onSelect }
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
  const inFlight = useRef<AbortController | undefined>(undefined)

  useEffect(
    () => () => {
      pick.current += 1
      inFlight.current?.abort()
    },
    [],
  )

  const suggest = useCallback(async (text: string, within: GeocodeScope) => {
    scope.current = within

    // ⚠ Never let this reject. The geocoder awaits it before rendering any suggestion, so a
    // throw here takes its own street addresses off the list too.
    try {
      session.current ??= searchSession()

      return await buildingSuggestions(text, {
        ...within,
        proximity: latest.current.proximity,
        sessionToken: session.current,
      })
    } catch {
      return []
    }
  }, [])

  const select = useCallback((feature: GeocodingFeature) => {
    const { onSelect: pass } = latest.current
    const ticket = (pick.current += 1)

    inFlight.current?.abort()

    if (!isBuildingFeature(feature)) return pass(feature)

    // The pick closes the billable session; the next search opens a new one.
    session.current = undefined
    setNoStreetAddress(false)

    const controller = new AbortController()

    inFlight.current = controller

    void buildingStreetAddress(feature, { ...scope.current, signal: controller.signal }).then(
      (address) => {
        if (ticket !== pick.current) return
        if (address) pass(address)
        else setNoStreetAddress(true)
      },
    )
  }, [])

  const clearNote = useCallback(() => setNoStreetAddress(false), [])

  return { suggest, select, noStreetAddress, clearNote }
}

/**
 * A Search Box session token.
 *
 * ⚠ `crypto.randomUUID` is undefined outside a secure context, and a host page served over plain
 * http is one — so calling it bare would throw where the widget is merely embedded badly, and
 * that throw would reach the geocoder and empty the suggestion list. Mapbox only needs the value
 * to group requests for billing, so any opaque string will do.
 */
const searchSession = () =>
  globalThis.crypto?.randomUUID?.() ??
  `sy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
