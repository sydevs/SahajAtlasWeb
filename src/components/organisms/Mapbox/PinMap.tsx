import type { MapRef } from 'react-map-gl/mapbox'

import { useMemo, useRef, useState } from 'react'
import ReactMapGL, { Marker } from 'react-map-gl/mapbox'

import { MAP_STYLES, loadMapLib } from './map-lib'
import { MARKER_IDS, markerColors, markerImages } from './markers'

import { useBrandPalette } from '@/config/theme/brand-palette'
import { useTheme } from '@/hooks/use-theme'

export type PinPoint = { latitude: number; longitude: number }

export type PinMapProps = {
  point: PinPoint
  /** Names the pin for a screen reader, and says how it moves. */
  label: string
  /** Called with each new position, from a drag and from an arrow key alike. */
  onMove: (point: PinPoint) => void
  /** Spoken after each move, given the position that was written. */
  announce: (point: PinPoint) => string
}

// Close enough to tell a building from the one next door, which is the question the pin answers,
// and wide enough that a short drag still reaches the neighbour.
const PIN_ZOOM = 17

// What one arrow press moves the pin, in pixels of the map's own box rather than in degrees: a
// step in degrees covers a different distance at every zoom and every latitude.
const NUDGE_PX = 8

const NUDGES: Record<string, [number, number]> = {
  ArrowUp: [0, -NUDGE_PX],
  ArrowDown: [0, NUDGE_PX],
  ArrowLeft: [-NUDGE_PX, 0],
  ArrowRight: [NUDGE_PX, 0],
}

// About a metre, so neither the stored point nor its readback claims more precision than a drag
// on a phone can carry.
const PLACES = 5

/** A position at the precision this pin claims. */
export const pinPrecision = ({ latitude, longitude }: PinPoint): PinPoint => ({
  latitude: Number(latitude.toFixed(PLACES)),
  longitude: Number(longitude.toFixed(PLACES)),
})

/**
 * A small map holding one pin the visitor places themselves — the venue's own point, which
 * SahajCloud stores.
 *
 * ⚠ **A pin that only drags fails WCAG 2.5.7**, so the pin is a button: the arrow keys move it by
 * `NUDGE_PX` and a live region speaks where it landed. Both paths call `onMove` with the same
 * shape, so nothing downstream can tell a drag from a key press.
 *
 * ⚠ **Its own map instance, and `reuseMaps` stays off here.** The atlas map parks its canvas for
 * the expanded map to adopt, and a second claimant would take it away. The camera is uncontrolled
 * and never moved — a nudge is far smaller than the box, and a fresh pick mounts a fresh map — so
 * there is no camera call to route through the `MapController` seam, which drives the atlas map
 * alone.
 *
 * Without `VITE_MAPBOX_ACCESSTOKEN` there is no map to draw and the picked address's own point
 * stands, as it did before a pin existed.
 */
export function PinMap({ point, label, onMove, announce }: PinMapProps) {
  const { theme } = useTheme()
  const palette = useBrandPalette()
  const map = useRef<MapRef>(null)
  const [spoken, setSpoken] = useState('')
  // The atlas's own pin art, so the venue reads as the same kind of mark here as on the map. At
  // one device pixel per CSS pixel: the browser scales an SVG, unlike Mapbox's icon atlas.
  const art = useMemo(
    () => markerImages(markerColors(palette), theme, 1).get(MARKER_IDS.point),
    [palette, theme],
  )
  const accessToken = import.meta.env.VITE_MAPBOX_ACCESSTOKEN

  if (!accessToken || !art) return null

  const move = (moved: PinPoint) => {
    const placed = pinPrecision(moved)

    onMove(placed)
    setSpoken(announce(placed))
  }

  const nudge = ([dx, dy]: [number, number]) => {
    const instance = map.current?.getMap()

    if (!instance) return

    const { x, y } = instance.project([point.longitude, point.latitude])
    const { lng, lat } = instance.unproject([x + dx, y + dy])

    move({ latitude: lat, longitude: lng })
  }

  return (
    <>
      <div className="h-[180px] w-full overflow-clip rounded-lg border border-divider">
        <ReactMapGL
          ref={map}
          // The wheel and a one-finger drag belong to the page this sits in, which scrolls: the
          // map takes them on Ctrl/⌘ + wheel and with two fingers. Read at construction, which is
          // all this map needs — it is never handed on.
          cooperativeGestures
          initialViewState={{ ...point, zoom: PIN_ZOOM }}
          mapLib={loadMapLib()}
          mapStyle={MAP_STYLES[theme]}
          mapboxAccessToken={accessToken}
          style={{ width: '100%', height: '100%' }}
        >
          <Marker
            draggable
            anchor="bottom"
            latitude={point.latitude}
            longitude={point.longitude}
            onDragEnd={(event) => move({ latitude: event.lngLat.lat, longitude: event.lngLat.lng })}
          >
            <button
              aria-label={label}
              className="touch-target relative block cursor-grab focus-ring"
              type="button"
              onKeyDown={(event) => {
                const step = NUDGES[event.key]

                if (!step) return
                // Or the arrow scrolls the panel this map sits in instead.
                event.preventDefault()
                nudge(step)
              }}
            >
              <img
                alt=""
                height={art.height}
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(art.svg)}`}
                width={art.width}
              />
            </button>
          </Marker>
        </ReactMapGL>
      </div>
      <span aria-live="polite" className="sr-only" role="status">
        {spoken}
      </span>
    </>
  )
}
