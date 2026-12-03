import { Plus } from 'lucide-react'

import { MapSlot } from './MapCorner'

import { Button } from '@/components/atoms/Button'
import { useAtlasNavigate } from '@/hooks/use-atlas-navigate'
import { useAddClassButton } from '@/hooks/use-add-class-link'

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

  return (
    <MapSlot className="mr-3 mb-3" position="bottom-right">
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
      </Button>
    </MapSlot>
  )
}
