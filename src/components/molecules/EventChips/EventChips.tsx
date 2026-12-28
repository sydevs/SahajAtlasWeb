import clsx from 'clsx'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/components/atoms/Chip'
import { useLocale } from '@/hooks/use-locale'

export type EventChipsProps = {
  /** The class's type label ("Weekly class"), or none. */
  type?: string
  /** The language codes to name, folded into one chip. */
  languages?: string[]
  /** Draws the Today chip. */
  today?: boolean
  className?: string
}

/**
 * The event's triage chips, all `flat`: the type (primary), the language(s) folded into one
 * chip (secondary), and "Today" (contrast). Each shows only when given: which chips a surface
 * draws is `surfaceView`'s decision, so pass `useEventDisplay`'s `surfaces.card` or `.page` values. For a chip
 * of your own, use the `Chip` atom.
 */
export function EventChips({ type, languages = [], today = false, className }: EventChipsProps) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()
  const languageText = languages.map((code) => languageLabel(code)).join(', ')

  if (!type && !languageText && !today) return null

  return (
    <div className={clsx('flex flex-wrap items-center gap-1', className)}>
      {type && <Chip color="primary">{type}</Chip>}
      {languageText && <Chip color="secondary">{languageText}</Chip>}
      {today && <Chip color="contrast">{t('event.display.chip_today')}</Chip>}
    </div>
  )
}
