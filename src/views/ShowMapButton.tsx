import { MapIcon } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { useLocale } from '@/hooks/use-locale'

/**
 * The room a list leaves at its foot while "Show map" floats over it, as `--sy-float-h`: the
 * button's 40px and 16px either side. The Drawer body's trailing spacer reads it
 * (`drawer-style.ts`); the inline column pads by it.
 */
export const SHOW_MAP_CLEARANCE = '[--sy-float-h:72px]'

/**
 * "Show map", in one column only: floating at the bottom middle while the map is out of view —
 * scrolled away above the inline list, or covered by the expanded map's tall sheet. Its caller
 * decides when, and what it does: inline it opens the map over the page; over the map it lowers
 * the sheet.
 */
export function ShowMapButton({ onClick }: { onClick: () => void }) {
  const { t } = useLocale()

  return (
    <Button
      className="fixed start-1/2 bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-[45] -translate-x-1/2 shadow-lg rtl:translate-x-1/2"
      color="primary"
      radius="full"
      variant="solid"
      onClick={onClick}
    >
      <MapIcon aria-hidden size={18} />
      {t('common.map.show')}
    </Button>
  )
}
