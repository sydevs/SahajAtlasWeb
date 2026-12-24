import type { EventDisplayStrings, EventSurface } from '@/hooks/use-event-display'

import clsx from 'clsx'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/components/atoms/Chip'
import { useLocale } from '@/hooks/use-locale'

export type EventChipsProps = {
  /** The parent's `useEventDisplay(event)`, shared with its EventFacts. */
  strings: EventDisplayStrings
  /** The class's language codes, folded into one chip. */
  languages: string[]
  /** Which view's chips to draw: the class page or a list card. */
  surface?: EventSurface
  className?: string
}

/**
 * The event's triage chips, all `flat`: the type (primary), the language(s) folded into one
 * chip (secondary), and "Today" (contrast). Which of them show is `surfaceView`'s decision; this
 * only renders it. The page always names the languages; a card drops them for a class held only
 * in the viewer's language, and is the only surface that draws "Today". For a chip of your own,
 * use the `Chip` atom.
 */
export function EventChips({ strings, languages, surface = 'page', className }: EventChipsProps) {
  const { t } = useTranslation()
  const { languageCode: uiLanguage, languageLabel } = useLocale()
  const { type, today } = strings.surfaces[surface]

  // A card drops the chip only for a class held in the viewer's language alone. Held in more than
  // one, it names them all, the viewer's included, so the chip never reads as "not yours".
  const onlyOwn =
    surface === 'card' && languages.length === 1 && languages[0].split('-')[0] === uiLanguage
  const languageText =
    languages.length && !onlyOwn ? languages.map((code) => languageLabel(code)).join(', ') : null

  if (!type && !languageText && !today) return null

  return (
    <div className={clsx('flex flex-wrap items-center gap-1', className)}>
      {type && <Chip color="primary">{type}</Chip>}
      {languageText && <Chip color="secondary">{languageText}</Chip>}
      {today && <Chip color="contrast">{t('event.display.chip_today')}</Chip>}
    </div>
  )
}
