import { type Copy } from './copy'

import { Button } from '@/components/atoms/Button'
import { Modal, ModalBody, ModalContent, ModalFooter } from '@/components/atoms/Modal'
import { SearchFilters } from '@/components/organisms/SearchFilters'
import {
  DEFAULT_FILTERS,
  type EventFilters,
  type FilterFacets,
  hasActiveFilters,
} from '@/lib/shape'

// The Modal atom is centred; under `sm` this lays it along the phone's bottom edge instead, full
// width, as a sheet. `!`: the atom appends a class rather than merging it, so its centring would
// otherwise win.
const PHONE_SHEET =
  'max-sm:top-auto! max-sm:bottom-0! max-sm:left-0! max-sm:w-full! max-sm:max-w-none! max-sm:translate-x-0! max-sm:translate-y-0! max-sm:rounded-b-none! max-sm:max-h-[calc(100dvh-24px)]!'

/**
 * The filters as a sheet that always has a way out: the title and × stay at the top, the
 * questions scroll inside it (and only inside it), and "Clear all" and "Show N centres" stay at the
 * bottom. Along the phone's bottom edge on a narrow screen, centred on a wide one. The page behind
 * cannot scroll while it is open and scrolls again once it closes; Escape and a tap outside close
 * it too.
 *
 * Built from the widget's own Modal and filter form (`SearchFilters`), both unchanged.
 */
export function FilterSheet({
  open,
  onOpenChange,
  value,
  onChange,
  facets,
  copy,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: EventFilters
  onChange: (filters: EventFilters) => void
  facets: FilterFacets
  copy: Copy
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className={PHONE_SHEET} closeLabel={copy.close} title={copy.filters}>
        {/* `overscroll-contain`: a scroll that reaches the end stays in the sheet rather than
            moving the page behind it, which is what reads as a locked screen on a phone. */}
        <ModalBody className="overscroll-contain border-t border-divider py-4">
          <SearchFilters facets={facets} value={value} onChange={onChange} />
        </ModalBody>
        <ModalFooter className="pb-[max(12px,env(safe-area-inset-bottom))]">
          <Button
            disabled={!hasActiveFilters(value)}
            variant="bordered"
            onClick={() => onChange(DEFAULT_FILTERS)}
          >
            {copy.clearAll}
          </Button>
          <Button className="flex-1" color="primary" onClick={() => onOpenChange(false)}>
            {copy.showCentres(facets.counts.total)}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
