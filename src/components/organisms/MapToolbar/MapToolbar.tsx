import { type ReactNode, memo } from 'react'

import { FilterMenus } from '@/components/organisms/FilterMenus'

export type MapToolbarProps = {
  /** What the row leads with, at its start: a list's Calendar, or the calendar's List. */
  leading?: ReactNode
}

/**
 * The toolbar above the inline embed's map, on the views whose results it filters: a view's own
 * control at its start, then the filter buttons, on one line where they fit and one Filters button
 * where they would wrap (`FilterMenus fit`). One gap between every control. The full map's corner
 * takes the floating filter buttons on their own (`FullInterface`), and the map's credits stay on
 * the map (`MapCorner`).
 */
export const MapToolbar = memo(function MapToolbar({ leading }: MapToolbarProps) {
  return (
    <div className="flex items-start gap-2">
      {leading}
      <FilterMenus fit />
    </div>
  )
})
