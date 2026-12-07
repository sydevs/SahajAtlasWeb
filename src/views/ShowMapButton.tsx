import { type MouseEvent, useCallback, useEffect, useEffectEvent, useRef } from 'react'
import { MapIcon } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { useLocale } from '@/hooks/use-locale'

/**
 * The room a list leaves at its foot while "Show map" floats over it, as `--sy-float-h`: the
 * button's 40px and 16px either side. The Drawer body's trailing spacer reads it
 * (`drawer-style.ts`).
 */
export const SHOW_MAP_CLEARANCE = '[--sy-float-h:72px]'

/**
 * "Show map", in one column only: floating at the bottom middle while the map is out of view —
 * scrolled away above the inline list, or covered by the expanded map's tall sheet. Its caller
 * decides when, and what it does: inline it opens the map over the page; over the map it lowers
 * the sheet.
 */
export function ShowMapButton({
  onClick,
  sticky = false,
}: {
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  /**
   * In the page's flow, at the end of the inline column: it sticks to the bottom of the screen
   * while the column runs on below, and stops where the column ends rather than following the
   * visitor past the widget. Otherwise it floats fixed, over the expanded map's sheet.
   */
  sticky?: boolean
}) {
  const { t } = useLocale()
  const button = (
    <Button
      className={
        sticky
          ? 'pointer-events-auto shadow-lg'
          : 'fixed start-1/2 bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-[45] -translate-x-1/2 shadow-lg rtl:translate-x-1/2'
      }
      color="primary"
      radius="full"
      variant="solid"
      onClick={onClick}
    >
      <MapIcon aria-hidden size={18} />
      {t('countries.show_map')}
    </Button>
  )

  return sticky ? (
    // Its own 40px and the 16px under it are the room it takes at the column's foot, so the list
    // above it needs no padding of its own.
    <div className="pointer-events-none sticky bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-[2] mt-4 flex justify-center">
      {button}
    </div>
  ) : (
    button
  )
}

/**
 * Hands focus on when pressing "Show map" takes it away: over the phone sheet the press lowers
 * the sheet, which hides the button that held focus and would leave it on the dialog. Call the
 * returned `arm` with the pressed button; once `shown` goes false, focus moves to `next()`. Only a
 * focused button arms it, so a tap that focused nothing moves nothing.
 */
export function useFocusOnHide(shown: boolean, next: () => HTMLElement | null | undefined) {
  const armed = useRef(false)
  const handOff = useEffectEvent(() => next()?.focus())

  useEffect(() => {
    if (shown || !armed.current) return
    armed.current = false
    handOff()
  }, [shown])

  return useCallback((button: HTMLElement) => {
    armed.current = button.matches(':focus')
  }, [])
}
