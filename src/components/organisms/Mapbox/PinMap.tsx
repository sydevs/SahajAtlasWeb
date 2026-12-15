import type { MapRef } from 'react-map-gl/mapbox'

import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ReactMapGL, { Marker } from 'react-map-gl/mapbox'

import { MAP_STYLES, loadMapLib } from './map-lib'
import { MARKER_IDS, markerColors, markerDataUri, markerImages } from './markers'

import { useBrandPalette } from '@/config/theme/brand-palette'
import { useTheme } from '@/hooks/use-theme'

export type PinPoint = { latitude: number; longitude: number }

export type PinMapProps = {
  point: PinPoint
  /** Called with each new position, from a drag and from an arrow key alike. */
  onMove: (point: PinPoint) => void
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

// How close to the edge a nudged pin may land before the map follows it. Wider than the pin's own
// art, so the whole mark stays in view rather than half of it.
const EDGE_PX = 40

// About a metre of each number, which is finer than a drag on a phone places the pin, so the
// readback never implies more than the visitor did.
const SPOKEN_PLACES = 5

/**
 * A small map holding one pin the visitor places themselves — the venue's own point, which
 * SahajCloud stores. ⚠ **A pin that only drags fails WCAG 2.5.7**, so the pin is a button the
 * arrow keys move, and a live region speaks where it landed. A drag and a key press call `onMove`
 * alike, so nothing downstream can tell them apart.
 */
export function PinMap({ point, onMove }: PinMapProps) {
  const { t } = useTranslation()
  const { theme } = useTheme()
  const palette = useBrandPalette()
  const map = useRef<MapRef>(null)
  const [spoken, setSpoken] = useState('')
  // The atlas's own pin art, so the venue reads as the same kind of mark here as on the map. At
  // one device pixel per CSS pixel: the browser scales an SVG, unlike Mapbox's icon atlas.
  const art = useMemo(() => {
    const image = markerImages(markerColors(palette), theme, 1).get(MARKER_IDS.point)

    return image && { ...image, src: markerDataUri(image) }
  }, [palette, theme])
  // ⚠ Whether a pin is shown at all is `PlaceStep`'s one answer, which the help line beside it
  // reads too. Take the token here, never branch on it: a second answer draws that line over an
  // empty box, which is what a tokenless playground and accessibility build render.
  const accessToken = import.meta.env.VITE_MAPBOX_ACCESSTOKEN

  if (!art) return null

  const move = (moved: PinPoint) => {
    onMove(moved)
    setSpoken(
      t('submit.a11y.pin_moved', {
        latitude: moved.latitude.toFixed(SPOKEN_PLACES),
        longitude: moved.longitude.toFixed(SPOKEN_PLACES),
      }),
    )
  }

  const nudge = ([dx, dy]: [number, number]) => {
    const instance = map.current?.getMap()

    if (!instance) return

    const from = instance.project([point.longitude, point.latitude])
    const [x, y] = [from.x + dx, from.y + dy]
    const { lng, lat } = instance.unproject([x, y])
    const box = instance.getContainer()

    move({ latitude: lat, longitude: lng })
    // The camera is otherwise still, so a pin nudged far enough would leave the box with no way
    // back: the map follows it instead.
    if (
      x < EDGE_PX ||
      y < EDGE_PX ||
      x > box.clientWidth - EDGE_PX ||
      y > box.clientHeight - EDGE_PX
    ) {
      instance.panBy([dx, dy], { duration: 0 })
    }
  }

  return (
    <>
      <div className="h-[180px] w-full overflow-clip rounded-lg border border-divider">
        {/* ⚠ Its own instance, with `reuseMaps` off: the atlas map parks its canvas for the
            expanded map to adopt, and a second claimant would take it away. Its camera moves only
            to follow a nudged pin, so none of it belongs to the `MapController` seam. */}
        <ReactMapGL
          ref={map}
          // The wheel and a one-finger drag belong to the page this sits in, which scrolls: the
          // map takes them on Ctrl/⌘ + wheel and with two fingers. Read at construction, which is
          // all this map needs — it is never handed on.
          cooperativeGestures
          initialViewState={{ ...point, zoom: PIN_ZOOM }}
          // ⚠ Mapbox pans on the arrows from anywhere in the canvas container, which holds the
          // marker, and it reads the key before this component does. Off, the canvas answers no
          // key at all, so `onLoad` takes it out of the tab order too.
          keyboard={false}
          mapLib={loadMapLib()}
          mapStyle={MAP_STYLES[theme]}
          mapboxAccessToken={accessToken}
          style={{ width: '100%', height: '100%' }}
          onLoad={(event) => void (event.target.getCanvas().tabIndex = -1)}
        >
          <Marker
            draggable
            anchor="bottom"
            latitude={point.latitude}
            longitude={point.longitude}
            onDragEnd={(event) => move({ latitude: event.lngLat.lat, longitude: event.lngLat.lng })}
          >
            {/* vaul reads a downward drag inside the sheet as the sheet's own unless a control
                says otherwise, and dragging the pin down the map is exactly that gesture. */}
            <button
              data-vaul-no-drag
              aria-label={t('submit.a11y.move_pin')}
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
              <img alt="" height={art.height} src={art.src} width={art.width} />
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
