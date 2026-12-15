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
  // address's coordinates (#634), so a dependency on the numbers would fly this map again on
  // every nudge — and `framePlace` flies to `EVENT_ZOOM`, taking back any zoom they had set here.
  // The point is read when a pick frames, like the controller beside it.
  const picked = place ? (place.mapboxId ?? place.label) : null
  const at = useRef(place)

  live.current = controller
  at.current = place

  useEffect(() => {
    const { latitude, longitude } = at.current ?? {}

    if (latitude == null || longitude == null) {
      if (before.current) live.current.restore(before.current)
      before.current = null

      return
    }
    before.current ??= currentCamera()
    live.current.framePlace(
      online ? { latitude, longitude, kind: 'online' } : { latitude, longitude },
    )
  }, [picked, online])

  useEffect(
    () => () => {
      if (before.current) live.current.restore(before.current)
    },
    [],
  )
}
