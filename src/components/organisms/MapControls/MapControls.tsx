import { memo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LocateFixed } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { HoverLabel } from '@/components/atoms/HoverLabel'
import { Spinner } from '@/components/atoms/Spinner'
import { useFindMe } from '@/components/organisms/Mapbox/find-me'
import { useFilterButtonsShown } from '@/hooks/use-filter-buttons'
import { useLocateState } from '@/hooks/use-locator'

export type MapControlsProps = {
  /**
   * `floating` (default): lifted off the map, in its top-right corner (`Mapbox`'s
   * `controls`). `inline`: a row in the toolbar above the inline embed's map.
   */
  variant?: 'floating' | 'inline'
  /**
   * The filter buttons (`FilterMenus`), in the same variant. Floating, they show in find-me's
   * place while `useFilterButtonsShown` holds; inline, whenever given.
   */
  filterMenus?: ReactNode
  /**
   * "Find my location" where the filter buttons are not shown. Off on a page with nothing to
   * look for near the visitor, such as a class's own.
   */
  findMe?: boolean
}

const publishButton = (button: HTMLButtonElement | null) => useFindMe.setState({ button })

/** "Find my location", as the map publishes it (`find-me.ts`). */
function FindMe({ floating }: { floating: boolean }) {
  const { t } = useTranslation()
  const locate = useFindMe((s) => s.locate)
  // The shared request's phase, from either control: a Near me fix lights this button too.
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
 * The map's controls: the filter buttons where they show, "Find my location" where they do not
 * (their Where menu's Near me asks the same question). Floating in the full map's corner, or a
 * row in the toolbar above the inline embed's map. The credits are not here: they belong to the
 * map itself (`MapCorner`).
 */
export const MapControls = memo(function MapControls({
  variant = 'floating',
  filterMenus,
  findMe = true,
}: MapControlsProps) {
  const claimed = useFilterButtonsShown()
  const floating = variant === 'floating'
  const menus = filterMenus && (!floating || claimed) ? filterMenus : null

  if (!floating) {
    return (
      <div className="flex items-start gap-1">
        <div className="flex min-w-0 flex-1 justify-end">{menus}</div>
        {findMe && !menus && <FindMe floating={false} />}
      </div>
    )
  }

  return menus ?? (findMe ? <FindMe floating /> : null)
})
