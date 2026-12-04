import type { AttributionControl, IControl, Map as MapboxMap } from 'mapbox-gl'
import type { ControlPosition } from 'react-map-gl/mapbox'

import { memo, type ReactNode, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useControl } from 'react-map-gl/mapbox'

import { useMapCorner } from '@/config/store'

/**
 * The map's top-right corner as ONE Mapbox control, so Mapbox's `position` prop places all of it
 * and no stylesheet rule moves its corner (`docs/rules/mapbox.md`): whatever the caller hands it
 * (the full map's floating filter buttons, `FullInterface`), with the credits under them.
 *
 * The credits are Mapbox's own compact `AttributionControl`, created here rather than added to
 * the map: its information button is the one collapsed form Mapbox's attribution guide allows, so
 * it keeps Mapbox's own look.
 */
class ControlCorner implements IControl {
  readonly slot = document.createElement('div')
  private readonly root = document.createElement('div')

  constructor(private readonly attribution: AttributionControl) {
    // 12px in from the edges, as every `MapSlot` corner is: change them together. The top inset also clears a phone's status bar where `viewport-fit=cover` runs
    // the map beneath it. ⚠ The 10px gap is the credits' 44px tap area overhanging its 24px
    // button on a touch screen: any less and the button above it takes the shared pixels.
    this.root.className =
      'sy-map-corner pointer-events-auto mt-[calc(12px+env(safe-area-inset-top,0px))] mr-3 flex flex-col items-end gap-2.5'
    // Empty, as on the inline map, the slot takes no gap above the credits.
    this.slot.className = 'empty:hidden'
    this.root.append(this.slot)
  }

  // The credits sit under the controls, so nothing beside them has to clear the credits, and they
  // open leftward from there.
  onAdd(map: MapboxMap) {
    this.root.append(this.attribution.onAdd(map))

    return this.root
  }

  /** `visibility`, so a hidden corner also leaves the tab order and the accessibility tree. */
  hide(hidden: boolean) {
    this.root.style.visibility = hidden ? 'hidden' : ''
  }

  onRemove() {
    this.attribution.onRemove()
    this.root.remove()
  }
}

// Memoised: the map re-renders on every hover and camera write, and the controls under this are
// the heaviest thing it would otherwise redraw each time.
export const MapCorner = memo(function MapCorner({ children }: { children?: ReactNode }) {
  // `compact` keeps the credits a round button until opened, not a strip of text across the map.
  // Its toggle's name stays in Mapbox's English: it labels legally required credits, not a
  // feature (sydevs/SahajCloud#1032).
  const corner = useControl(
    ({ mapLib }) => new ControlCorner(new mapLib.AttributionControl({ compact: true })),
    { position: 'top-right' },
  )

  // Straight off the store rather than a render later, so the drawer stack can unhide the corner
  // and move focus into it in one pass (the "Show map" hand-off to "Close map").
  useEffect(() => {
    corner.hide(useMapCorner.getState().hidden)

    return useMapCorner.subscribe(({ hidden }) => corner.hide(hidden))
  }, [corner])

  return children ? createPortal(children, corner.slot) : null
})

/** An empty Mapbox control: a box in one of the map's corners that React portals into. */
class Slot implements IControl {
  readonly slot = document.createElement('div')

  constructor(className: string) {
    this.slot.className = className
  }

  onAdd() {
    return this.slot
  }

  onRemove() {
    this.slot.remove()
  }
}

/**
 * Places `children` in one of the map's corners through Mapbox's own control placement, so
 * Mapbox's corner stacks it with whatever else it holds and no stylesheet rule moves it
 * (`docs/rules/mapbox.md`). Every corner of ours but the top right is one of these.
 *
 * ⚠ `position` and `className` are read once, when the control is constructed: Mapbox exposes no
 * setter for a control's corner, so neither follows a later render.
 *
 * Memoised, as the top-right corner is: the map re-renders on every hover and camera write, and
 * what sits in these corners is the heaviest thing it would otherwise redraw each time.
 */
export const MapSlot = memo(function MapSlot({
  position,
  className,
  children,
}: {
  position: ControlPosition
  /** The inset in from the map's edges, 12px like the top-right corner's unless something else
   *  in that corner says otherwise. */
  className: string
  children: ReactNode
}) {
  const [slot] = useState(() => new Slot(`pointer-events-auto ${className}`))

  useControl(() => slot, { position })

  return createPortal(children, slot.slot)
})

/** The map's one action, in the bottom-left corner: the inline map's "Expand map". */
export const MapAction = memo(function MapAction({ children }: { children: ReactNode }) {
  return (
    <MapSlot className="mb-3 ml-3" position="bottom-left">
      {children}
    </MapSlot>
  )
})
