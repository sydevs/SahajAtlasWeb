import type { Geojson } from '@/types'

import { useCallback, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

import { useAtlasNavigate } from '@/hooks/use-atlas-navigate'
import { useLocale } from '@/hooks/use-locale'
import { locatedPlace } from '@/lib/geolocation'
import { placeSearchPath } from '@/lib/shape'

/**
 * What "find my location" does: open the distance-ranked results, centered on the visitor.
 *
 * **This is a navigation, not a camera command.** The URL becomes `/search?center=…&bbox=…`, so
 * SearchView's `frameSearch` caps the fit at `VENUE_MAX_ZOOM` and the list re-ranks from the new
 * center. Mapbox's own control only moved the camera, leaving the classes off-screen at zoom 15.
 *
 * ⚠ Two structural reasons put this handler here, not in `Mapbox.tsx`: importing `views/shared.tsx`
 * there would be a real cycle (it pulls `MapSearch` from the organisms barrel, which re-exports
 * `Mapbox`), and `Mapbox.tsx` is a SIBLING of `MapboxControllerProvider`, not a descendant, so
 * `useMapController()` would silently hand it the no-op.
 *
 * @param geojson The caller's own feed, passed in to avoid a second `['geojson', locale]` observer.
 */
export function useGeolocateToSearch(geojson: Geojson | undefined) {
  const navigate = useAtlasNavigate()
  // This is the RAW navigate, for the naming replace below.
  // `useAtlasNavigate` is for pushes. It stamps an incrementing `atlasDepth` and remembers the outgoing camera.
  // Doing either for an entry that added no history would leave Back naming a step that does not exist.
  // Its own docblock reserves it for pushes, the same way the filters' in-place writes do.
  const replace = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { locale } = useLocale()

  /**
   * ⚠ **The handler below is memoized with empty deps, so it must not close over router state.**
   * react-map-gl re-assigns the control's props to a ref every render and reads each handler off
   * it, so the prop itself is live — what cannot change is the callback's own closure. (The
   * `locale` prop IS construction-only; `Mapbox.tsx` documents that separately.)
   */
  const live = useRef({ navigate, replace, location, searchParams, geojson, locale })

  live.current = { navigate, replace, location, searchParams, geojson, locale }

  // Not theoretical: the first version read `searchParams` from the closure, and the stale
  // `replace` it carried rewrote `/search?center=…&bbox=…` back to the route the widget had been
  // on when the map mounted, dropping the search just performed. Only a browser test caught it.
  // `Mapbox` re-renders on filter and location changes, so the ref is current before any press.
  return useCallback((position: GeolocationPosition) => {
    const { navigate: go, searchParams: params, geojson: feed, locale: lang } = live.current
    // `locatedPlace` rounds before anything serializes it. That rounding lives there, not in
    // `placeSearchPath`: the other callers pass a typed geocode or an IP guess, both already
    // public and coarse, and blurring those would only cost accuracy.
    const { place, named } = locatedPlace(position.coords, feed, { locale: lang, naming: true })

    // This navigates FIRST, on the coordinates alone.
    // Getting here may already have cost many seconds of `positionOptions.timeout`.
    // So nothing else may wait before the map moves and the list re-ranks.
    const target = placeSearchPath(params, place)

    go(target)

    // `?q` fills the search field, so it says where the results are from; `?cc` turns on the
    // country-site offer and the foreign-distance rule. A `GeolocationPosition` supplies neither.
    // Rebuilt from the same `params` and `place` rather than merged onto whatever the URL says by
    // then, so the naming cannot disturb the search it is naming.
    void named.then((name) => {
      if (!name?.q && !name?.countryCode) return

      // ⚠ **This labels only the search we started, and only while the visitor is still on it.**
      // This promise resolves a few hundred ms late, easily long enough to tap a class.
      // A `replace` fired then would overwrite THAT route with the search, with no Back to undo it.
      // Comparing against the route we pushed is exact, because both sides come from `placeSearchPath` over the same inputs.
      const now = live.current.location

      if (`${now.pathname}${now.search}` !== target) return

      live.current.replace(placeSearchPath(params, { ...place, ...name }), {
        replace: true,
        // This carries the state explicitly. The raw navigate forwards only what it is given.
        // Dropping the entry's `atlasDepth` would make the drawer's X climb to the structural parent instead of going back.
        // `MapSearch.setQuery` carries it for the same reason.
        state: now.state,
      })
    })
  }, [])
}
