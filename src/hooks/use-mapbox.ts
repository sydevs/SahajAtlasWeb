import { EasingOptions, PaddingOptions, LngLatBoundsLike } from 'mapbox-gl'
import { useCallback } from 'react'
import { useMap } from 'react-map-gl/mapbox'
import { create } from 'zustand/react'

import { type FitOptions, easeCamera, fitBoundsOptions, isWithinPaddedViewport } from '@/lib/camera'
import { useCameraSettled, useCameraTarget } from '@/config/store'

type PaddingState = {
  padding: PaddingOptions
  setPadding: (padding: PaddingOptions) => void
}

export const usePaddingState = create<PaddingState>((set) => ({
  padding: { left: 20, right: 20, top: 20, bottom: 20 },
  setPadding: (padding) => set(() => ({ padding })),
}))

// Feel knobs for the level-to-level camera transitions below. Mapbox's `flyTo` coordinates pan and
// zoom into one arc: `curve` is how far it arcs out to show the path (lower is flatter, with less
// zoom-out), `speed` is the velocity. The curve is tuned down from Mapbox's default of 1.42, the
// speed up from its 1.2, one pace for the inline and the expanded map alike (owner, 2026-12-01).
const FLY_CURVE = 1.2
const FLY_SPEED = 1.5
// `easeTo`'s duration, Mapbox's own 500ms default at the same pace as the flights.
const EASE_MS = 500 / 1.5

// REDUCED MOTION IS ALREADY HANDLED, AND MUST NOT BE HANDLED AGAIN HERE (#102): mapbox-gl branches
// inside all three calls this hook makes, reading the media query live, so a third check beside
// `providers.tsx` and `styles/vaul.css` could only drift from the branch that runs. Two additions
// would break it, and neither is used: `respectPrefersReducedMotion: false`, and `essential: true`.

/**
 * Claims the session's first camera command, returning true exactly once — `useCameraSettled`
 * (`config/store.ts`) holds the flag. Read imperatively, not through a selector, so the operations
 * below do not re-render every consumer on the map's hot path, which also spends the flag at CALL
 * time. Each operation bails on `!mapbox` first, so `useFrameOnTop`'s early run cannot spend it.
 */
const arriving = (): boolean => {
  const { settled, markSettled } = useCameraSettled.getState()

  markSettled()

  return !settled
}

/**
 * The map's own box, which every padded camera decision is measured inside. A map that is not
 * there has no box, so a caller holding one may ask without a guard of its own.
 */
export const mapSize = (
  map: { getContainer(): HTMLElement } | null | undefined,
): { width: number; height: number } => {
  const { clientWidth: width = 0, clientHeight: height = 0 } = map?.getContainer() ?? {}

  return { width, height }
}

export function useMapbox() {
  const { mapbox } = useMap()
  const padding = usePaddingState((s) => s.padding)
  const setPadding = usePaddingState((s) => s.setPadding)

  const changePadding = useCallback(
    (pad: number | PaddingOptions) => {
      if (typeof pad === 'number') {
        setPadding({ left: pad, right: pad, top: pad, bottom: pad })
      } else {
        setPadding({
          left: pad.left || 0,
          right: pad.right || 0,
          top: pad.top || 0,
          bottom: pad.bottom || 0,
        })
      }
    },
    [setPadding],
  )

  return {
    mapbox,
    padding,
    setPadding: changePadding,
    // `opts` layers a `maxZoom` cap and extra inset over the ambient drawer padding, so a tight or
    // single-event bbox cannot zoom past the cap and events stay off the edge. Mapbox's `fitBounds`
    // already flies — `linear` defaults to false, so it transitions through `flyTo`, forwarding our
    // curve and speed — which gives a region drill-in the same arc as flying into an event.
    fitBounds: useCallback(
      (bounds: LngLatBoundsLike, opts?: FitOptions) => {
        if (!mapbox) return

        const base = fitBoundsOptions(padding, mapSize(mapbox), opts)

        const destination = mapbox.cameraForBounds(bounds, base)

        if (arriving()) mapbox.fitBounds(bounds, { ...base, linear: true, animate: false })
        else
          mapbox.fitBounds(bounds, {
            ...base,
            curve: FLY_CURVE,
            speed: FLY_SPEED,
            easing: easeCamera,
          })

        // After the call, which fires `moveend` for any fly it interrupts. See `flyTo`.
        if (destination?.center && destination.zoom != null) {
          // Typed loosely, but `cameraForBounds` always builds this as a `LngLat`.
          const { lng, lat } = destination.center as { lng: number; lat: number }

          useCameraTarget.setState({
            target: { latitude: lat, longitude: lng, zoom: destination.zoom },
          })
        }
      },
      [mapbox, padding],
    ),
    // This checks whether an event's point sits inside the padded viewport, the map area the drawer does not cover.
    // So `frameEvent` can keep the zoom for an on-screen pin.
    isPointVisible: useCallback(
      (longitude: number, latitude: number) => {
        if (!mapbox) return false

        const { x, y } = mapbox.project([longitude, latitude])

        return isWithinPaddedViewport({ x, y }, mapSize(mapbox), padding)
      },
      [mapbox, padding],
    ),
    // This is the eased, non-flying camera operation, a plain `easeTo`.
    // `flyTo` and `fitBounds` above are the app's flying level transitions.
    // `moveMap` is the snappy one, kept for two deliberate exceptions: the world reset at zoom 0, and cluster expansion.
    moveMap: useCallback(
      (options: EasingOptions) => {
        if (!mapbox) return

        // This is already an `easeTo`, so nothing about the move changes on the first command.
        // It still marks the camera as arrived.
        // Otherwise, the world reset the root view performs would leave the next command thinking it was the first.
        arriving()

        const eased = { duration: EASE_MS, easing: easeCamera, ...options }

        if (eased.padding) {
          changePadding(eased.padding)
          mapbox.easeTo(eased)
        } else {
          mapbox.easeTo({ ...eased, padding })
        }

        // After the call, as in `flyTo`. Both callers pass a plain zoom, and cluster expansion
        // a `[lng, lat]`, so a click during either saves where the move is going too.
        const { lng, lat } = mapbox.getCenter()
        const center = options.center as [number, number] | undefined

        useCameraTarget.setState({
          target: {
            latitude: center?.[1] ?? lat,
            longitude: center?.[0] ?? lng,
            zoom: options.zoom ?? mapbox.getZoom(),
          },
        })
      },
      [mapbox, padding, changePadding],
    ),
    // The app's standard "move between levels" transition to a point and zoom, through Mapbox's
    // `flyTo`: ONE coordinated pan-and-zoom arc that stays wider mid-flight and zooms in near the
    // target, so the zoom never starts while the target is still crossing the screen. Used for
    // framing an event and for restoring a remembered camera, so in and out feel symmetric.
    flyTo: useCallback(
      (center: [number, number], zoom: number) => {
        if (!mapbox) return

        if (arriving()) mapbox.jumpTo({ center, zoom, padding })
        else
          mapbox.flyTo({
            center,
            zoom,
            padding,
            curve: FLY_CURVE,
            speed: FLY_SPEED,
            easing: easeCamera,
          })

        // Set after the call on purpose. Interrupting a fly fires that fly's `moveend` from
        // inside this call, and `moveend` clears the target (`Mapbox.tsx`). Set first, the new
        // destination would be wiped. A jump's `moveend` has already gone by then too, which
        // leaves a target naming the place the map is already at, until the next move ends.
        useCameraTarget.setState({
          target: { latitude: center[1], longitude: center[0], zoom },
        })
      },
      [mapbox, padding],
    ),
  }
}
