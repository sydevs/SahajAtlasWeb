import type { IControl } from 'mapbox-gl'

import { createPortal } from 'react-dom'
import { useControl } from 'react-map-gl/mapbox'
import { Plus } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { useAtlasNavigate } from '@/hooks/use-atlas-navigate'
import { useAddClassButton } from '@/hooks/use-add-class-link'

/** An empty Mapbox control: a slot in a corner that React portals the button into. */
class ControlSlot implements IControl {
  readonly slot = document.createElement('div')

  constructor() {
    this.slot.className = 'pointer-events-auto mr-4 mb-2'
  }

  onAdd() {
    return this.slot
  }

  onRemove() {
    this.slot.remove()
  }
}

/**
 * "Add a class" at the map's bottom right, on a wide map (#147): a host on a computer finds the
 * way in without scrolling to the end of a list. A Mapbox control, so Mapbox's own corner stacks
 * it above the Mapbox mark and no stylesheet rule places it (`docs/rules/mapbox.md`). It opens
 * the flow for the place on screen, whose panel docks in the same corner.
 */
export function AddClassControl() {
  const button = useAddClassButton()

  return button ? <AddClassButton {...button} /> : null
}

// Mounted only while the button shows, so the control leaves the map's corner with it.
function AddClassButton({ href, label, name }: { href: string; label: string; name: string }) {
  const navigate = useAtlasNavigate()
  const control = useControl(() => new ControlSlot(), { position: 'bottom-right' })

  return createPortal(
    <Button
      aria-label={name}
      className="shadow-lg"
      color="primary"
      radius="full"
      variant="solid"
      onClick={() => navigate(href)}
    >
      <Plus aria-hidden size={20} />
      {label}
    </Button>,
    control.slot,
  )
}
