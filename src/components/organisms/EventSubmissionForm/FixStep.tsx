import type { FixIntent, ListingErrors, ListingReport, ReportIntent } from '@/lib/event-submission'
import type { TranslationKey } from '@/types/i18next'

import { useTranslation } from 'react-i18next'
import {
  CalendarClock,
  ChevronRight,
  CircleOff,
  type LucideIcon,
  MapPin,
  MessageSquare,
  UserRound,
  UserX,
} from 'lucide-react'

import { StepHeading } from './fields'

import { Button } from '@/components/atoms/Button'
import { Input } from '@/components/atoms/Input'
import { RadioGroup } from '@/components/atoms/RadioGroup'
import { Textarea } from '@/components/atoms/Textarea'
import { FormField } from '@/components/molecules/FormField'
import { userSubmissionValueMax } from '@/config/api/mutate'
import { FIX_INTENTS } from '@/lib/event-submission'

const ANSWERS: Record<FixIntent, { key: TranslationKey; icon: LucideIcon }> = {
  when: { key: 'submit.fix.when', icon: CalendarClock },
  where: { key: 'submit.fix.where', icon: MapPin },
  details: { key: 'submit.fix.details', icon: UserRound },
  nobody: { key: 'submit.fix.nobody', icon: UserX },
  stopped: { key: 'submit.fix.stopped', icon: CircleOff },
  other: { key: 'submit.fix.other', icon: MessageSquare },
}

/** "What needs fixing?": each answer opens only the step that fixes it. */
export function FixStep({
  answers = FIX_INTENTS,
  onAnswer,
}: {
  /** The answers on offer. */
  answers?: readonly FixIntent[]
  onAnswer: (intent: FixIntent) => void
}) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-4">
      <StepHeading intro={t('submit.fix.intro')} title={t('submit.fix.title')} />
      <ul className="flex flex-col gap-2">
        {answers.map((intent) => {
          const { key, icon: Icon } = ANSWERS[intent]

          return (
            <li key={intent}>
              <Button
                className="h-auto min-h-12 w-full justify-start gap-3 py-3 text-start whitespace-normal"
                variant="flat"
                onClick={() => onAnswer(intent)}
              >
                <Icon aria-hidden className="shrink-0 text-primary-11" size={20} />
                <span className="min-w-0 flex-1">{t(key)}</span>
                <ChevronRight aria-hidden className="shrink-0 rtl:-scale-x-100" size={18} />
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const TITLES: Record<ReportIntent, TranslationKey> = {
  stopped: 'submit.note.stopped_title',
  nobody: 'submit.note.nobody_title',
  other: 'submit.note.other_title',
}

const PLACEHOLDERS: Record<ReportIntent, TranslationKey> = {
  stopped: 'submit.note.stopped_placeholder',
  nobody: 'submit.note.nobody_placeholder',
  other: 'submit.note.other_placeholder',
}

/** Each report keeps its own words, so answering a second one starts it blank. */
const NOTE_FIELDS = {
  stopped: 'stoppedNote',
  nobody: 'nobodyNote',
  other: 'other',
} as const satisfies Record<ReportIntent, keyof ListingReport>

const NOTES: Record<ReportIntent, (report: ListingReport) => string> = {
  stopped: (report) => report.stoppedNote,
  nobody: (report) => report.nobodyNote,
  other: (report) => report.other ?? '',
}

const INTROS: Record<ReportIntent, TranslationKey | undefined> = {
  stopped: 'submit.note.stopped_intro',
  nobody: 'submit.note.nobody_intro',
  other: undefined,
}

/**
 * A report no field holds: the class has stopped, nobody was there, or something else. What it
 * asks reaches our admins as the submission's note, and the listing stays as it is.
 */
export function NoteStep({
  intent,
  report,
  errors = {},
  today,
  onReport,
}: {
  intent: ReportIntent
  report: ListingReport
  errors?: ListingErrors
  /** `YYYY-MM-DD`: no visit or last class is in the future. */
  today: string
  onReport: (patch: Partial<ListingReport>) => void
}) {
  const { t } = useTranslation()
  const intro = INTROS[intent]

  return (
    <div className="flex flex-col gap-5">
      <StepHeading intro={intro && t(intro)} title={t(TITLES[intent])} />

      {intent === 'stopped' && (
        <FormField as="fieldset" label={t('submit.note.last_question')} name="submit-last-known">
          {(control) => (
            <div className="flex flex-col gap-3">
              <RadioGroup
                {...control}
                name="submit-last-known"
                options={[
                  { value: 'unsure', label: t('submit.note.last_unsure') },
                  { value: 'known', label: t('submit.note.last_known') },
                ]}
                value={report.lastClass ? 'known' : 'unsure'}
                onChange={(value) => onReport({ lastClass: value === 'known' ? today : '' })}
              />
              {report.lastClass && (
                <Input
                  aria-label={t('submit.note.last_date')}
                  max={today}
                  type="date"
                  value={report.lastClass}
                  onChange={(event) => onReport({ lastClass: event.target.value })}
                />
              )}
            </div>
          )}
        </FormField>
      )}

      {intent === 'nobody' && (
        <FormField optional htmlFor="submit-nobody-on" label={t('submit.note.nobody_date')}>
          {(control) => (
            <Input
              {...control}
              max={today}
              type="date"
              value={report.nobodyOn ?? ''}
              onChange={(event) => onReport({ nobodyOn: event.target.value })}
            />
          )}
        </FormField>
      )}

      <FormField
        error={errors.details && t('submit.note.other_required')}
        htmlFor="submit-report-details"
        label={t(intent === 'other' ? 'submit.note.other_label' : 'submit.note.details_label')}
        optional={intent !== 'other'}
        required={intent === 'other'}
      >
        {(control) => (
          <Textarea
            {...control}
            maxLength={userSubmissionValueMax('note')}
            placeholder={t(PLACEHOLDERS[intent])}
            rows={3}
            value={NOTES[intent](report)}
            onChange={(event) => onReport({ [NOTE_FIELDS[intent]]: event.target.value })}
          />
        )}
      </FormField>
    </div>
  )
}
