import type { GeolocateControl } from 'mapbox-gl'
import type { PositionAnswer, PositionSource } from '@/hooks/use-locator'

import { useEffect, useRef } from 'react'

import { useLocator } from '@/hooks/use-locator'

/**
 * Mapbox's `GeolocateControl`, rendered with `showButton={false}`, as the locator's source while
 * the map is mounted (`hooks/use-locator.tsx`): the place search's "Find my location" asks through
 * it, so Mapbox keeps the blue dot, the accuracy circle and the permission flow. The search field
 * reports a failure in place.
 *
 * @param onLocated what a fix that arrives unasked does — `useGeolocateToSearch`, which opens the
 *   results around it.
 */
export function useLocate(onLocated: (position: GeolocationPosition) => void) {
  const locator = useLocator()
  const geolocateRef = useRef<GeolocateControl>(null)
  // The request Mapbox is answering now, from either control.
  const answer = useRef<PositionAnswer | null>(null)

  useEffect(() => {
    const source: PositionSource = (next) => {
      const control = geolocateRef.current

      if (!control) return next.reject()

      answer.current = next

      // ⚠ `trigger()` answers false until the control's own setup has run, which waits on a
      // permissions query after the map loads, and it throws where the page has no geolocation at
      // all. Mapbox's own button was disabled through both; ours waits, or reports the failure.
      const ask = () => {
        try {
          if (control.trigger()) return
        } catch {
          answer.current = null

          return next.reject()
        }
        control.once('ready', ask)
      }

      ask()
    }

    locator.setSource(source)

    return () => {
      locator.setSource(null)
      // Mapbox answers nothing once its control has left the map.
      answer.current?.reject()
      answer.current = null
    }
  }, [locator])

  const onGeolocate = (position: GeolocationPosition) => {
    const pending = answer.current

    answer.current = null
    if (pending) return pending.resolve(position)

    // An answer that arrives after a reported failure wins: the map and list are right, and an
    // error on top of them would be false.
    locator.fix(position)
    onLocated(position)
  }

  const onError = () => {
    answer.current?.reject()
    answer.current = null
  }

  return { geolocateRef, onError, onGeolocate }
}
