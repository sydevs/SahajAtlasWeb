import { memo, type ReactNode, useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocateFixed } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { HoverLabel } from '@/components/atoms/HoverLabel'
import { Spinner } from '@/components/atoms/Spinner'
import { SettingsMenu } from '@/components/molecules/SettingsMenu'
import { FilterMenus, FilterPanelButton } from '@/components/organisms/FilterMenus'
import { useFindMe } from '@/components/organisms/Mapbox/find-me'
import { useIsShortViewport } from '@/config/responsive'
import { useFilterButtonsShown } from '@/hooks/use-filter-buttons'
import { useLocateState } from '@/hooks/use-locator'

export type MapToolbarProps = {
  /**
   * `floating` (default): lifted off the map, a column in its top-right corner (`Mapbox`'s
   * `controls`). `inline`: a row in the toolbar above the inline embed's map.
   */
  variant?: 'floating' | 'inline'
  /**
   * Whether the view's results take the filter buttons (`FilterMenus`), in the same variant.
   * Floating, they show beside the column while `useFilterButtonsShown` holds. Inline, on one line
   * where they fit, and as one Filters button where they would wrap.
   */
  filters?: boolean
  /**
   * "Find my location" where the filter buttons are not shown. Off on a page with nothing to
   * look for near the visitor, such as a class's own.
   */
  findMe?: boolean
  /** Inline only: what the row leads with, at its start: a list's Calendar, or the calendar's List. */
  leading?: ReactNode
}

const publishButton = (button: HTMLButtonElement | null) => useFindMe.setState({ button })

/** "Find my location", as the map publishes it (`find-me.ts`). */
function FindMe({ floating }: { floating: boolean }) {
  const { t } = useTranslation()
  const locate = useFindMe((s) => s.locate)
  // The shared request's phase, from either control: a fix the place search asked for lights this.
  const { phase } = useLocateState()
  const label = t('common.map.find_my_location')

  // No map to answer it, as in a story of these controls alone.
  if (!locate) return null

  const button = (
    <Button
      ref={publishButton}
      isIconOnly
      aria-busy={phase === 'locating' || undefined}
      aria-label={label}
      radius={floating ? 'full' : 'sm'}
      size={floating ? 'md' : 'sm'}
      variant={floating ? 'floating' : 'ghost'}
      onClick={locate}
    >
      {phase === 'locating' ? (
        <Spinner decorative color="current" size="sm" />
      ) : (
        <LocateFixed
          className={
            phase === 'found'
              ? 'text-primary-11'
              : phase === 'failed'
                ? 'text-danger-11'
                : undefined
          }
          size={20}
        />
      )}
    </Button>
  )

  return floating ? <HoverLabel text={label}>{button}</HoverLabel> : button
}

/**
 * The map's toolbar: the filter buttons where they show, "Find my location" where they do not
 * (the place search offers it there), and the settings menu. Floating in the full map's corner, or
 * a row above the inline embed's map, led there by a list's Calendar or the calendar's List. The
 * credits are not here: they belong to the map itself (`MapCorner`).
 */
export const MapToolbar = memo(function MapToolbar({
  variant = 'floating',
  filters = false,
  findMe = true,
  leading,
}: MapToolbarProps) {
  const claimed = useFilterButtonsShown()
  // A phone on its side is too short for a column, so the buttons run as a row there, clear of
  // the short window's sheet, which `DrawerStack` caps by the same signal.
  const short = useIsShortViewport()
  const floating = variant === 'floating'
  const menus = !filters ? null : floating ? (
    claimed && <FilterMenus variant="floating" />
  ) : (
    <FitOrCollapse collapsed={<FilterPanelButton />} row={<FilterMenus wrap={false} />} />
  )

  if (!floating) {
    return (
      <div className="flex items-start gap-1">
        {leading}
        {/* Over a map strip as wide as the page, on a phone, the controls start at its left edge,
            where the list below them starts; beside a list, they sit over the map's right. */}
        <div className="flex min-w-0 flex-1 items-start gap-1 @min-sy-cols:justify-end">
          {menus}
          {findMe && !menus && <FindMe floating={false} />}
        </div>
        <SettingsMenu align="end" className="-me-1.5 pointer-coarse:-me-3" variant="ghost" />
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2">
      {menus}
      <div className={short ? 'flex flex-row gap-2' : 'flex flex-col gap-2'}>
        {findMe && !menus && <FindMe floating />}
        <SettingsMenu labelled align="end" />
      </div>
    </div>
  )
})

/**
 * The row where it fits its box on one line, and the one Filters button where it would not: the
 * toolbar never wraps. What fits is a question of the row's own width, which its answers change
 * ("Tue, Wed · Evening"), so no container breakpoint can ask it: a hidden copy of the row, at its
 * natural width, is measured against the box, and says when there is room again once the button
 * has taken the row's place. Measured in a layout effect, so no frame shows the wrong one. The box
 * takes the alignment its row gives it.
 */
function FitOrCollapse({ row, collapsed }: { row: ReactNode; collapsed: ReactNode }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [probe, setProbe] = useState<HTMLDivElement | null>(null)
  const [fits, setFits] = useState(true)

  useLayoutEffect(() => {
    if (!box || !probe) return
    const read = () => setFits(probe.offsetWidth <= box.clientWidth)

    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)

    observer.observe(box)
    observer.observe(probe)

    return () => observer.disconnect()
  }, [box, probe])

  return (
    // ⚠ Inline-size containment, so the box's width is only what its parent leaves it: sized by
    // its content, the one-line row would be the toolbar's narrowest width, and the page would
    // widen to hold it. Not `contain: layout`, which would re-parent the fixed layer.
    <div
      ref={setBox}
      className="relative flex min-w-0 flex-1 [justify-content:inherit] [contain:inline-size]"
    >
      {/* Clipped to the box, so a copy wider than the page cannot widen it. */}
      <div aria-hidden inert className="invisible absolute inset-0 overflow-hidden">
        <div ref={setProbe} className="w-max">
          {row}
        </div>
      </div>
      {fits ? row : collapsed}
    </div>
  )
}
