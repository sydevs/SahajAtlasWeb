import type { SummaryListRow } from '@/components/molecules/SummaryList'
import type { EventDisplayStrings } from '@/hooks/use-event-display'
import type {
  ListingDraft,
  ListingReport,
  ListingSection,
  ListingSender,
  ReportIntent,
} from '@/lib/event-submission'
import type { Event } from '@/types'
import type { TranslationKey } from '@/types/i18next'
import type { ReactNode, Ref } from 'react'

import { DateTime } from 'luxon'
import { useTranslation } from 'react-i18next'

import { GroupHeading, StepHeading } from './fields'

import { Alert } from '@/components/atoms/Alert'
import { Button } from '@/components/atoms/Button'
import { Input } from '@/components/atoms/Input'
import { Textarea } from '@/components/atoms/Textarea'
import { EventFacts } from '@/components/molecules/EventFacts'
import { FormField } from '@/components/molecules/FormField'
import { SummaryList } from '@/components/molecules/SummaryList'
import { userSubmissionValueMax } from '@/config/api/mutate'
import { useEventDisplay } from '@/hooks/use-event-display'
import { useLocale } from '@/hooks/use-locale'
import { formatDate, zoneCity } from '@/lib/time'

/** A line of the listing a correction can change, and the draft fields its Undo takes back. */
type ChangeRow = {
  id: string
  label: TranslationKey
  /** A place's type travels with it: half an undo would leave an online class with a street. */
  fields: (keyof ListingDraft)[]
}

const CHANGE_ROWS: ChangeRow[] = [
  { id: 'title', label: 'submit.details.name_label', fields: ['title'] },
  {
    id: 'when',
    label: 'submit.summary.when',
    fields: [
      'repeats',
      'weekdays',
      'interval',
      'monthlyBy',
      'firstDate',
      'startTime',
      'endTime',
      'customEnd',
    ],
  },
  { id: 'last', label: 'submit.when.last_class', fields: ['endsOn', 'endDate'] },
  { id: 'zone', label: 'submit.summary.zone', fields: ['timeZone'] },
  { id: 'where', label: 'submit.summary.where', fields: ['eventType', 'address', 'city'] },
  { id: 'venue', label: 'submit.where.venue_name_label', fields: ['venueName'] },
  { id: 'room', label: 'submit.where.room_floor_label', fields: ['room'] },
  { id: 'link', label: 'submit.where.online_url_label', fields: ['onlineUrl'] },
  { id: 'languages', label: 'submit.details.languages_label', fields: ['languages'] },
  {
    id: 'contact',
    label: 'submit.summary.contact',
    fields: ['showContact', 'contactName', 'contactPhone', 'contactEmail'],
  },
  { id: 'description', label: 'submit.about.description_label', fields: ['description'] },
  { id: 'website', label: 'submit.details.website_label', fields: ['website'] },
]

/** The draft fields `row` covers, taken from `from` — what an Undo puts back. */
export const revertRow = (rowId: string, from: ListingDraft): Partial<ListingDraft> => {
  const row = CHANGE_ROWS.find(({ id }) => id === rowId)

  return Object.fromEntries((row?.fields ?? []).map((field) => [field, from[field]]))
}

const changed = (row: ChangeRow, draft: ListingDraft, base: ListingDraft) =>
  row.fields.some((field) => JSON.stringify(draft[field]) !== JSON.stringify(base[field]))

export type CheckStepProps = {
  draft: ListingDraft
  /** The draft as it will publish, for the schedule's words. */
  listing: Event
  /** A correction: the class as published, its draft, and the report beside the changes. */
  correction?: { event: Event; baseDraft: ListingDraft; report: ListingReport }
  sender: ListingSender
  onSender: (patch: Partial<ListingSender>) => void
  emailError: boolean
  onEdit: (section: ListingSection) => void
  onUndo: (rowId: string) => void
  onRemoveReport: (intent: ReportIntent) => void
  onMore: () => void
  /** Where the security check renders, and what it says while it holds Send back. */
  challenge: { ref: Ref<HTMLDivElement>; waiting: boolean; blocked: ReactNode }
  /** Copy for a refusal or a correction with nothing in it, shown above Send. */
  problem?: ReactNode
}

/**
 * Check: the listing read back line by line before it is sent, then the sender's own address.
 * A new listing shows every line with Edit, and the optional parts left empty in one "Not added"
 * row with Add. A correction shows only what changes, as Was and Now with Undo, and its report.
 */
export function CheckStep({
  draft,
  listing,
  correction,
  sender,
  onSender,
  emailError,
  onEdit,
  onUndo,
  onRemoveReport,
  onMore,
  challenge,
  problem,
}: CheckStepProps) {
  const { t } = useTranslation()
  const strings = useEventDisplay(listing)
  const baseStrings = useEventDisplay(correction?.event ?? listing)
  const lines = useLines()

  return (
    <div className="flex flex-col gap-6">
      {correction ? (
        <>
          <StepHeading intro={t('submit.changes.intro')} title={t('submit.changes.title')} />
          <Changes
            baseLines={lines.of(correction.baseDraft, baseStrings)}
            correction={correction}
            draft={draft}
            lines={lines.of(draft, strings)}
            onRemoveReport={onRemoveReport}
            onUndo={onUndo}
          />
          <Button className="self-start" color="primary" variant="flat" onClick={onMore}>
            {t('submit.changes.more')}
          </Button>
        </>
      ) : (
        <>
          <StepHeading intro={t('submit.review.intro')} title={t('submit.review.title')} />
          <Listing
            draft={draft}
            lines={lines.of(draft, strings)}
            strings={strings}
            onEdit={onEdit}
          />
        </>
      )}

      <section className="flex flex-col gap-3">
        <GroupHeading
          help={t('submit.review.sender_email_help')}
          title={t('submit.review.you_title')}
        />
        <FormField
          error={emailError && t('common.form_errors.email')}
          htmlFor="submit-sender-email"
          label={t('submit.review.sender_email_label')}
        >
          {(control) => (
            <Input
              {...control}
              autoComplete="email"
              inputMode="email"
              type="email"
              value={sender.email}
              onChange={(event) => onSender({ email: event.target.value })}
            />
          )}
        </FormField>
        <FormField optional htmlFor="submit-note" label={t('submit.review.admin_note_label')}>
          {(control) => (
            <Textarea
              {...control}
              maxLength={userSubmissionValueMax('note')}
              rows={2}
              value={sender.note}
              onChange={(event) => onSender({ note: event.target.value })}
            />
          )}
        </FormField>
      </section>

      {/* Kept mounted while blocked, so a retry renders the challenge back into it. */}
      <div ref={challenge.ref} className={challenge.blocked ? 'hidden' : 'empty:hidden'} />
      {challenge.waiting && (
        <p className="text-sm text-gray-11" role="status">
          {t('submit.review.checking')}
        </p>
      )}
      {challenge.blocked}
      {problem}
    </div>
  )
}

type Lines = Record<string, string>

/** Each line of a listing as words, from a draft and the display strings of what it publishes. */
function useLines() {
  const { t } = useTranslation()
  const { formatLocale, languageLabel } = useLocale()
  const of = (from: ListingDraft, display: EventDisplayStrings): Lines => {
    const { primary, time } = display.surfaces.page.when
    const online = from.eventType === 'online'

    return {
      title: from.title.trim(),
      when: from.startTime ? [primary, time].filter(Boolean).join(' · ') : '',
      last:
        from.endsOn && from.endDate
          ? formatDate(DateTime.fromISO(from.endDate), formatLocale)
          : t('submit.summary.no_end'),
      zone: zoneCity(from.timeZone),
      where: online
        ? from.city
          ? t('submit.review.online_line', { city: from.city.city ?? from.city.label })
          : ''
        : (from.address?.label ?? ''),
      venue: online ? '' : from.venueName.trim(),
      room: online ? '' : from.room.trim(),
      link: online ? from.onlineUrl.trim() : '',
      languages: from.languages.map(languageLabel).join(', '),
      contact: from.showContact
        ? [from.contactName, from.contactPhone, from.contactEmail]
            .map((part) => part.trim())
            .filter(Boolean)
            .join(' · ')
        : '',
      description: from.description.trim(),
      website: from.website.trim(),
    }
  }

  return { of }
}

/**
 * A new listing, every line with Edit, and the optional parts left empty named together in one
 * last row with Add. When and where
 * read as the class page's own facts; the join link, which the page never shows, follows the where
 * fact.
 */
function Listing({
  draft,
  lines,
  strings,
  onEdit,
}: {
  draft: ListingDraft
  lines: Lines
  strings: EventDisplayStrings
  onEdit: (section: ListingSection) => void
}) {
  const { t } = useTranslation()
  const action = (label: string, section: ListingSection, add = false) => {
    const word = t(add ? 'submit.review.add' : 'submit.review.edit')

    return (
      <Button
        aria-label={`${word}: ${label}`}
        color="primary"
        size="sm"
        variant="ghost"
        onClick={() => onEdit(section)}
      >
        {word}
      </Button>
    )
  }
  const row = (
    id: string,
    label: TranslationKey,
    section: ListingSection,
    value: string,
  ): SummaryListRow => {
    const name = t(label)

    return { id, label: name, value, action: action(name, section) }
  }
  // The optional parts, each a row once filled in. Those left out share one last row, so a short
  // listing does not read as a column of gaps.
  const optional = [
    row('contact', 'submit.summary.contact', 'details', lines.contact),
    row('description', 'submit.about.description_label', 'details', lines.description),
    row('website', 'submit.details.website_label', 'details', lines.website),
  ]
  const missing = optional.filter((part) => !part.value)
  const notAdded = t('submit.review.not_added')

  return (
    <SummaryList
      rows={[
        {
          ...row('when', 'submit.summary.when', 'when', lines.when),
          value: (
            <div className="flex flex-col gap-1">
              <EventFacts preview only="when" strings={strings} />
              {draft.endsOn && (
                <p className="text-gray-11">
                  {t(
                    draft.repeats === 'once'
                      ? 'submit.summary.last_day_line'
                      : 'submit.summary.last_line',
                    { date: lines.last },
                  )}
                </p>
              )}
            </div>
          ),
        },
        {
          ...row('where', 'submit.summary.where', 'where', lines.where),
          value: (
            <div className="flex flex-col gap-1">
              <EventFacts preview only="where" strings={strings} />
              {lines.link && <p className="text-gray-11">{lines.link}</p>}
            </div>
          ),
        },
        row('languages', 'submit.details.languages_label', 'details', lines.languages),
        ...optional.filter((part) => part.value),
        ...(missing.length > 0
          ? [
              {
                id: 'not-added',
                label: notAdded,
                value: missing.map((part) => part.label).join(', '),
                muted: true,
                action: action(notAdded, 'details', true),
              },
            ]
          : []),
      ]}
    />
  )
}

const REPORT_TITLES: Record<ReportIntent, TranslationKey> = {
  stopped: 'submit.changes.stopped',
  nobody: 'submit.changes.nobody',
  other: 'submit.changes.other',
}

/** A correction's changes, each as Was and Now with Undo, then its report. */
function Changes({
  draft,
  correction,
  lines,
  baseLines,
  onUndo,
  onRemoveReport,
}: {
  draft: ListingDraft
  correction: NonNullable<CheckStepProps['correction']>
  lines: Lines
  baseLines: Lines
  onUndo: (rowId: string) => void
  onRemoveReport: (intent: ReportIntent) => void
}) {
  const { t } = useTranslation()
  const { formatLocale } = useLocale()
  const { baseDraft, report } = correction
  const blank = (value: string) => value || t('submit.changes.removed')
  const changes: SummaryListRow[] = CHANGE_ROWS.filter((row) => changed(row, draft, baseDraft)).map(
    (row) => {
      const label = t(row.label)
      const undo = t('submit.changes.undo')

      return {
        id: row.id,
        label,
        previous: blank(baseLines[row.id]),
        value: blank(lines[row.id]),
        action: (
          <Button
            aria-label={`${undo}: ${label}`}
            color="primary"
            size="sm"
            variant="ghost"
            onClick={() => onUndo(row.id)}
          >
            {undo}
          </Button>
        ),
      }
    },
  )
  const day = (iso: string) => formatDate(DateTime.fromISO(iso), formatLocale)
  const reports: [ReportIntent, string][] = [
    ...(report.stopped
      ? [
          [
            'stopped',
            report.lastClass
              ? t('submit.changes.report_last', { date: day(report.lastClass) })
              : t('submit.changes.report_last_unknown'),
          ] as [ReportIntent, string],
        ]
      : []),
    ...(report.nobodyOn !== null
      ? [
          [
            'nobody',
            report.nobodyOn
              ? t('submit.changes.nobody_on', { date: day(report.nobodyOn) })
              : t('submit.changes.report_info'),
          ] as [ReportIntent, string],
        ]
      : []),
    ...(report.other !== null ? [['other', report.other] as [ReportIntent, string]] : []),
  ]
  const rows: SummaryListRow[] = [
    ...changes,
    ...reports.map(([intent, value]): SummaryListRow => {
      const label = t(REPORT_TITLES[intent])
      const remove = t('submit.changes.remove')

      return {
        id: `report-${intent}`,
        label,
        value,
        action: (
          <Button
            aria-label={`${remove}: ${label}`}
            color="primary"
            size="sm"
            variant="ghost"
            onClick={() => onRemoveReport(intent)}
          >
            {remove}
          </Button>
        ),
      }
    }),
  ]

  if (rows.length === 0) {
    return <Alert color="neutral" description={t('submit.changes.none')} size="sm" />
  }

  return (
    <SummaryList
      changeLabels={{ previous: t('submit.changes.was'), current: t('submit.changes.now') }}
      rows={rows}
    />
  )
}
