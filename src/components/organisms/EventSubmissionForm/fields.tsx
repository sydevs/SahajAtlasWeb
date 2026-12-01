import type { ListingDraft, ListingErrors, TextIssue } from '@/lib/event-submission'
import type { TranslationKey } from '@/types/i18next'

import { useTranslation } from 'react-i18next'

import { draftPlaceName, titleSlot } from '@/lib/event-submission'

/** The Events title's own bound. */
export const TITLE_MAX = 100
/** The contact and room fields' bound on an Event. */
export const CONTACT_MAX = 100

export type StepProps = {
  draft: ListingDraft
  errors?: ListingErrors
  onChange: (patch: Partial<ListingDraft>) => void
}

/** A step's own heading, with the one line under it that says what the step is for. */
export function StepHeading({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-lg leading-snug font-semibold">{title}</h3>
      {intro && <p className="text-sm text-gray-11">{intro}</p>}
    </div>
  )
}

/** A heading for a group of fields inside a step. */
export function GroupHeading({ title, help }: { title: string; help?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <h4 className="text-base font-semibold">{title}</h4>
      {help && <p className="text-sm text-gray-11">{help}</p>}
    </div>
  )
}

const AUTO_TITLES = {
  morning: 'event.auto_title.morning',
  afternoon: 'event.auto_title.afternoon',
  evening: 'event.auto_title.evening',
  default: 'event.auto_title.default',
} as const satisfies Record<ReturnType<typeof titleSlot>, TranslationKey>

/**
 * The title SahajCloud gives an in-person class left unnamed, from the same templates it reads
 * (`event.auto_title`). `null` for an online class, whose title names a region the widget cannot
 * know, and before there is a place to name.
 */
export function useAutoTitle(draft: ListingDraft): string | null {
  const { t } = useTranslation()
  const place = draftPlaceName(draft)

  if (draft.eventType === 'online' || !place) return null

  return t(AUTO_TITLES[titleSlot(draft.startTime)], { place })
}

const ISSUE_KEYS = {
  time: 'submit.errors.room_time',
  link: 'submit.errors.room_link',
  free: 'submit.errors.room_free',
} as const satisfies Record<TextIssue, TranslationKey>

/** One sentence per detail in a room that belongs elsewhere, saying where it goes. */
export function useRoomIssues(issues: TextIssue[]): string | undefined {
  const { t } = useTranslation()

  return issues.length > 0 ? issues.map((issue) => t(ISSUE_KEYS[issue])).join(' ') : undefined
}
