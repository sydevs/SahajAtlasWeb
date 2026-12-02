import type { ListingRepeats, MonthlyBy } from '@/lib/event-submission'
import type { ListingChecks, ScheduleWarnings } from '@/lib/listing-checks'
import type { Event } from '@/types'
import type { TranslationKey } from '@/types/i18next'

import { DateTime } from 'luxon'
import { useTranslation } from 'react-i18next'

import { type StepProps, ListingPreview } from './fields'

import { Checkbox } from '@/components/atoms/Checkbox'
import { Input } from '@/components/atoms/Input'
import { Select, SelectItem } from '@/components/atoms/Select'
import { ToggleGroup, ToggleGroupItem } from '@/components/atoms/ToggleGroup'
import { EventFacts } from '@/components/molecules/EventFacts'
import { FormField } from '@/components/molecules/FormField'
import { useEventDisplay } from '@/hooks/use-event-display'
import { useLocale } from '@/hooks/use-locale'
import {
  SESSION_LENGTHS,
  endAfter,
  firstDateOnDays,
  firstDateOptions,
  monthlyOptions,
  resolvedMonthlyBy,
  sessionMinutes,
  todayIn,
  weekdayCode,
} from '@/lib/event-submission'
import { firstWeekday, formatDate, weekdayNames, zoneCity } from '@/lib/time'
import { DATE } from '@/lib/event-submission/shared'
import { WeekdaySchema, type Weekday } from '@/types/event'

const REPEATS: { value: ListingRepeats; key: TranslationKey }[] = [
  { value: 'weekly', key: 'submit.when.weekly' },
  { value: 'monthly', key: 'submit.when.monthly' },
  { value: 'once', key: 'submit.when.once' },
]

const LENGTH_KEYS = {
  60: 'submit.when.duration_60',
  90: 'submit.when.duration_90',
  120: 'submit.when.duration_120',
} as const satisfies Record<(typeof SESSION_LENGTHS)[number], TranslationKey>

const FIRST_DATE_WARNINGS = {
  past: 'submit.when.first_past',
  far: 'submit.when.first_far',
} as const satisfies Record<NonNullable<ScheduleWarnings['firstDate']>, TranslationKey>

const LENGTH_WARNINGS = {
  none: 'submit.when.length_none',
  long: 'submit.when.length_long',
} as const satisfies Record<NonNullable<ScheduleWarnings['length']>, TranslationKey>

const WEEK_KEYS = {
  '1': 'event.recurrence.monthly_1st',
  '2': 'event.recurrence.monthly_2nd',
  '3': 'event.recurrence.monthly_3rd',
  '4': 'event.recurrence.monthly_4th',
} as const satisfies Record<string, TranslationKey>

/**
 * Time: how often, the day, the start, then how long. Under it the schedule reads back as the
 * class page's own when fact, and names the zone the times are in wherever that fact does not.
 */
export function TimeStep({
  draft,
  errors = {},
  onChange,
  listing,
  correction,
  checks,
}: StepProps & {
  /** The draft as it will publish, read back in the summary line. */
  listing: Event
  /** A correction keeps the week the class started in when its day changes. */
  correction: boolean
  /** The flow's checks, or null while they load. */
  checks: ListingChecks | null
}) {
  const { t } = useTranslation()
  const { formatLocale, formatRegion } = useLocale()
  const strings = useEventDisplay(listing)
  const today = todayIn(draft.timeZone)
  const names = weekdayNames(formatLocale, 'short')
  const longNames = weekdayNames(formatLocale)
  // The visitor's own region decides where the week starts, as the calendar's does (#568).
  const weekStart = firstWeekday(formatLocale, formatRegion)
  // The locale's own week order: Monday first in most of Europe, Sunday in the US.
  const days = WeekdaySchema.options.map((_, i) => WeekdaySchema.options[(i + weekStart - 1) % 7])
  const minutes = sessionMinutes(draft.startTime, draft.endTime)
  const warnings = checks?.schedule(draft, { today, isNew: !correction }) ?? {}
  const length = draft.customEnd
    ? 'custom'
    : SESSION_LENGTHS.find((option) => option === minutes)?.toString()
  const repeating = draft.repeats !== 'once'
  const zone = t('event.display.zone_time', { city: zoneCity(draft.timeZone) })
  const namesZone = strings.surfaces.page.when.time?.includes(zone) ?? false

  const setStart = (startTime: string) =>
    onChange({
      startTime,
      // A length already chosen moves with the start; a typed end stays where it was put.
      ...(!draft.customEnd && minutes !== null && { endTime: endAfter(startTime, minutes) }),
    })

  const setDays = (next: string[]) => {
    const weekdays = days.filter((day) => next.includes(day)) as Weekday[]

    onChange({
      weekdays,
      firstDate: firstDateOnDays(draft.firstDate, weekdays, { today, keepStart: correction }),
    })
  }

  // A class turned weekly keeps meeting on the day its first date already falls on.
  const setRepeats = (repeats: ListingRepeats) => {
    const first = DateTime.fromISO(draft.firstDate)
    const keepDay = repeats === 'weekly' && draft.weekdays.length === 0 && first.isValid

    onChange({ repeats, ...(keepDay && { weekdays: [weekdayCode(first.weekday)] }) })
  }

  const monthlyLabel = (by: MonthlyBy) => {
    const first = DateTime.fromISO(draft.firstDate)
    const weekday = first.isValid ? names[first.weekday - 1] : ''

    if (by === 'date') return t('event.recurrence.monthly_date', { day: first.day })
    if (by === 'last') return t('event.recurrence.monthly_last', { weekday })

    const week = String(Math.ceil(first.day / 7)) as keyof typeof WEEK_KEYS

    return t(WEEK_KEYS[week], { weekday })
  }

  return (
    <div className="flex flex-col gap-5">
      <FormField as="fieldset" label={t('submit.when.how_often')} name="submit-repeats">
        {(control) => (
          <ToggleGroup
            {...control}
            joined
            className="grid grid-cols-3"
            size="md"
            type="single"
            value={draft.repeats}
            onValueChange={(value) => value && setRepeats(value as ListingRepeats)}
          >
            {REPEATS.map(({ value, key }) => (
              <ToggleGroupItem key={value} value={value}>
                {t(key)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </FormField>

      {draft.repeats === 'weekly' && (
        <FormField
          as="fieldset"
          error={errors.weekdays && t('submit.errors.weekday')}
          label={t('submit.when.weekday_label')}
          name="submit-weekdays"
        >
          {(control) => (
            // Joined, as the filters' days are: seven gapped days fall under the 44px tap floor
            // on a phone; flush, they keep it down to a 360px screen (#432). The abbreviation is
            // the name (WCAG 2.5.3); `title` keeps the full day within a pointer's reach.
            <ToggleGroup
              {...control}
              joined
              className="grid grid-cols-7"
              size="md"
              type="multiple"
              value={draft.weekdays}
              onValueChange={setDays}
            >
              {days.map((day) => {
                const index = WeekdaySchema.options.indexOf(day)

                return (
                  <ToggleGroupItem
                    key={day}
                    className="min-w-0 px-0"
                    title={longNames[index]}
                    value={day}
                  >
                    {names[index]}
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
          )}
        </FormField>
      )}

      {/* A weekly class that already runs has a first date nobody needs to see again. A new one
          picks it from the dates its days fall on, so it waits for a day, and the first class
          cannot miss them. */}
      {!(draft.repeats === 'weekly' && (correction || draft.weekdays.length === 0)) && (
        <FormField
          error={errors.firstDate && t('submit.errors.first_date')}
          help={draft.repeats === 'weekly' ? t('submit.when.first_help') : undefined}
          htmlFor="submit-first-date"
          label={t(repeating ? 'submit.when.first_class' : 'submit.when.date')}
          warning={warnings.firstDate && t(FIRST_DATE_WARNINGS[warnings.firstDate])}
        >
          {(control) =>
            draft.repeats === 'weekly' ? (
              <Select
                {...control}
                value={draft.firstDate}
                onValueChange={(firstDate) => onChange({ firstDate })}
              >
                {firstDateOptions(draft.weekdays, today, draft.firstDate).map((date) => (
                  <SelectItem key={date} value={date}>
                    {formatDate(DateTime.fromISO(date), formatLocale)}
                  </SelectItem>
                ))}
              </Select>
            ) : (
              <Input
                {...control}
                min={correction ? undefined : today}
                type="date"
                value={draft.firstDate}
                onChange={(event) =>
                  onChange({
                    firstDate: event.target.value,
                    monthlyBy: resolvedMonthlyBy(event.target.value, draft.monthlyBy),
                  })
                }
              />
            )
          }
        </FormField>
      )}

      {/* How long it runs, or for a one-off how many days, reads from its first date, so it waits
          for one and follows it. */}
      {DATE.test(draft.firstDate) && (
        <div className="flex flex-col gap-3">
          <Checkbox
            appearance="checkbox"
            checked={draft.endsOn}
            onCheckedChange={(checked) => onChange({ endsOn: checked === true })}
          >
            {t(repeating ? 'submit.when.ends_toggle' : 'submit.when.multi_day')}
          </Checkbox>
          {draft.endsOn && (
            <FormField
              error={
                errors.endDate &&
                t(repeating ? 'submit.errors.last_date' : 'submit.errors.last_day')
              }
              htmlFor="submit-end-date"
              label={t(repeating ? 'submit.when.last_class' : 'submit.when.last_day')}
            >
              {(control) => (
                <Input
                  {...control}
                  min={
                    repeating
                      ? draft.firstDate
                      : DateTime.fromISO(draft.firstDate).plus({ days: 1 }).toISODate()!
                  }
                  type="date"
                  value={draft.endDate}
                  onChange={(event) => onChange({ endDate: event.target.value })}
                />
              )}
            </FormField>
          )}
        </div>
      )}

      {draft.repeats === 'monthly' && monthlyOptions(draft.firstDate).length > 1 && (
        <FormField as="fieldset" label={t('submit.when.monthly_by')} name="submit-monthly-by">
          {(control) => (
            <ToggleGroup
              {...control}
              className="flex flex-col items-stretch"
              size="md"
              type="single"
              value={resolvedMonthlyBy(draft.firstDate, draft.monthlyBy)}
              onValueChange={(value) => value && onChange({ monthlyBy: value as MonthlyBy })}
            >
              {monthlyOptions(draft.firstDate).map((by) => (
                <ToggleGroupItem key={by} className="justify-start px-3" value={by}>
                  {monthlyLabel(by)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </FormField>
      )}

      <FormField
        error={errors.startTime && t('submit.errors.start_time')}
        htmlFor="submit-start-time"
        label={t('submit.when.start_time')}
      >
        {(control) => (
          <Input
            {...control}
            type="time"
            value={draft.startTime}
            onChange={(event) => setStart(event.target.value)}
          />
        )}
      </FormField>

      {/* How long it runs is measured from the start, so it waits for one. */}
      {draft.startTime && (
        <>
          <FormField optional as="fieldset" label={t('submit.when.duration')} name="submit-length">
            {(control) => (
              <ToggleGroup
                {...control}
                className="grid grid-cols-2 gap-2"
                size="md"
                type="single"
                value={length ?? ''}
                onValueChange={(value) => {
                  // Pressing the chosen length again takes it back: the class then shows a start only.
                  if (!value) return onChange({ customEnd: false, endTime: '' })
                  if (value === 'custom') return onChange({ customEnd: true })
                  onChange({ customEnd: false, endTime: endAfter(draft.startTime, Number(value)) })
                }}
              >
                {SESSION_LENGTHS.map((option) => (
                  <ToggleGroupItem key={option} value={String(option)}>
                    {t(LENGTH_KEYS[option])}
                  </ToggleGroupItem>
                ))}
                <ToggleGroupItem value="custom">{t('submit.when.duration_custom')}</ToggleGroupItem>
              </ToggleGroup>
            )}
          </FormField>

          {draft.customEnd && (
            <FormField
              error={errors.endTime && t('submit.errors.end_time')}
              help={
                minutes !== null && draft.endTime < draft.startTime
                  ? t('submit.when.overnight')
                  : undefined
              }
              htmlFor="submit-end-time"
              label={t('submit.when.end_time')}
              warning={warnings.length && t(LENGTH_WARNINGS[warnings.length])}
            >
              {(control) => (
                <Input
                  {...control}
                  type="time"
                  value={draft.endTime}
                  onChange={(event) => onChange({ endTime: event.target.value })}
                />
              )}
            </FormField>
          )}
        </>
      )}

      <ListingPreview>
        {listing.schedule && (
          <>
            <EventFacts preview only="when" strings={strings} />
            {/* The when fact names the first session only, so the last one follows, as on Check. */}
            {draft.endsOn && DATE.test(draft.endDate) && (
              <p className="text-sm text-gray-11">
                {t(repeating ? 'submit.summary.last_line' : 'submit.summary.last_day_line', {
                  date: formatDate(DateTime.fromISO(draft.endDate), formatLocale),
                })}
              </p>
            )}
            {!namesZone && (
              <p className="text-sm text-gray-11">
                {t('submit.when.zone_note', { zone: zoneCity(draft.timeZone) })}
              </p>
            )}
          </>
        )}
      </ListingPreview>
    </div>
  )
}
