import type { ListingDraft } from '@/lib/event-submission'

import { useEffect, useRef } from 'react'

import { type CameraSnapshot, currentCamera } from '@/config/store'
import { useMapController } from '@/hooks/use-map-controller'
import { draftPlace } from '@/lib/event-submission'

/**
 * A new class's picked place on the map (#147): its address as the highlighted pin, an online
 * class's city as an online class's marker, with the camera brought to it. The camera the page had
 * comes back when the place is cleared or the flow closes.
 *
 * The controller is read through a ref: its identity follows the camera padding, which a sheet drag
 * moves, and re-framing on that would pull the map back to the place under the visitor's pan.
 */
export function usePickedPlaceOnMap(draft: ListingDraft | null) {
  const controller = useMapController()
  const live = useRef(controller)
  const before = useRef<CameraSnapshot | null>(null)
  const place = draft && draftPlace(draft)
  const online = draft?.eventType === 'online'
  // ⚠ **The camera follows the PICK, never the point.** The visitor's own pin writes the picked
  // address's coordinates (#634), and `framePlace` flies to `EVENT_ZOOM`, so framing each move
  // would take back any pan or zoom they had made here. A move carries the highlighted pin alone.
  const picked = place ? `${online}|${place.mapboxId ?? place.label}` : null
  const framed = useRef<string | null>(null)
  const { latitude, longitude } = place ?? {}

  live.current = controller

  useEffect(() => {
    if (latitude == null || longitude == null) {
      if (before.current) live.current.restore(before.current)
      before.current = null
      framed.current = null

      return
    }
    const point = online
      ? { latitude, longitude, kind: 'online' as const }
      : { latitude, longitude }

    if (framed.current === picked) return live.current.movePlace(point)

    before.current ??= currentCamera()
    framed.current = picked
    live.current.framePlace(point)
  }, [picked, online, latitude, longitude])

  useEffect(
    () => () => {
      if (before.current) live.current.restore(before.current)
    },
    [],
  )
}
