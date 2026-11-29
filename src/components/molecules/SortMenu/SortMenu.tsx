import type { SortOrder } from '@/lib/shape'

import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/atoms/Button'
import { Menu, MenuContent, MenuRadioItem } from '@/components/atoms/Menu'
import { useSetSortOrder, useSortOrder } from '@/hooks/use-sort'
import { SORT_ORDERS } from '@/lib/shape'

/**
 * The results-list sort selector: a ghost trigger showing `Sort:
 * <current>` with a caret, opening a radio menu of the orderings
 * (Recommended, Closest, Soonest) with a checkmark on the active one. It
 * reads and writes `?sort=`. This is presentation only, so picking an
 * order re-sorts the visible list without refetching (see `EventsList`).
 * This is a Radix dropdown menu through the `Menu` atom's parts, rather than the Dropdown or
 * Select atoms, which do not model a checked selection. SettingsMenu makes the same choice.
 */
export function SortMenu() {
  const { t } = useTranslation()
  const order = useSortOrder()
  const setOrder = useSetSortOrder()

  // `modal={false}`: this menu opens inside the draggable vaul drawer.
  // Radix's default modal scroll-lock and body pointer-events trap fight
  // the sheet's own drag and scroll.
  return (
    <Menu modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button size="sm" variant="ghost">
          <span>
            {t('search.sort.label')}: {t(`search.sort.${order}`)}
          </span>
          <ChevronDown size={16} />
        </Button>
      </DropdownMenu.Trigger>

      <MenuContent align="end">
        <DropdownMenu.RadioGroup
          value={order}
          onValueChange={(value) => setOrder(value as SortOrder)}
        >
          {SORT_ORDERS.map((value) => (
            <MenuRadioItem key={value} value={value}>
              <span>{t(`search.sort.${value}`)}</span>
            </MenuRadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </MenuContent>
    </Menu>
  )
}
