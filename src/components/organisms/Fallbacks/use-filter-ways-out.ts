import type { AlertAction } from '@/components/atoms/Alert'

import { FunnelX, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useFilterCounts } from '@/hooks/use-filter-counts'
import { useEventFilters, useSetFilters } from '@/hooks/use-filters'
import { useFilterRecovery } from '@/hooks/use-filter-recovery'

// Counts only here: a list with classes has no removal to offer. Clear resets the answers, not
// the place, so a removal that takes the only answer does all of Clear and is offered alone (#736).
export function useFilterWaysOut(): AlertAction[] {
  const { t } = useTranslation()
  const { setFilters, clearFilters } = useSetFilters()
  const filters = useEventFilters()
  const removal = useFilterRecovery(filters, useFilterCounts(filters)?.recovery, setFilters)
  const clear = { label: t('filters.chrome.clear'), icon: FunnelX, onClick: clearFilters }

  if (!removal) return [clear]

  return [
    { label: removal.label, icon: X, onClick: removal.apply },
    ...(removal.clearsAll ? [] : [clear]),
  ]
}
