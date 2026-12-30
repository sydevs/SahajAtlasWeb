import { useTranslation } from 'react-i18next'
import { LocateFixed } from 'lucide-react'

import { SpinnerGlyph } from '@/components/atoms/Icons'

export type NearMeOptionProps = {
  /** The locate request is out, so the row says so and the glyph spins. */
  locating?: boolean
  /** Asks for the visitor's location. */
  onLocate: () => void
}

/** The empty place search's offer to rank classes from where the visitor stands. */
export function NearMeOption({ locating = false, onLocate }: NearMeOptionProps) {
  const { t } = useTranslation()

  return (
    <button
      data-near-offer
      data-vaul-no-drag
      aria-busy={locating || undefined}
      className="flex w-full items-center gap-2.5 px-4 py-3 text-start text-sm text-foreground focus-ring hover:bg-gray-3"
      type="button"
      onClick={onLocate}
    >
      {locating ? (
        <SpinnerGlyph aria-hidden className="size-5" />
      ) : (
        <LocateFixed aria-hidden className="shrink-0 text-primary-11" size={18} />
      )}
      <span className="truncate">
        {t(locating ? 'countries.locating' : 'countries.find_my_location')}
      </span>
    </button>
  )
}
