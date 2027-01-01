import type { ListingRepeats, MonthlyBy } from '@/lib/event-submission'
import type { Event } from '@/types'
import type { TranslationKey } from '@/types/i18next'

import { DateTime } from 'luxon'
import { useTranslation } from 'react-i18next'

import { type StepProps, DraftField, ListingPreview } from './fields'

import { Checkbox } from '@/components/atoms/Checkbox'
import { Input } from '@/components/atoms/Input'
import { Select } from '@/components/atoms/Select'
import { ToggleGroup } from '@/components/atoms/ToggleGroup'
import { EventWhen } from '@/components/molecules/EventFacts'
import { InputField } from '@/components/molecules/InputField'
import { WEEK_NUMBER_KEYS, useEventDisplay } from '@/hooks/use-event-display'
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
} from '@/lib/event-submission'
import { isDate, weekdayCode } from '@/lib/shape'
import { firstWeekday, formatDate, weekdayNames, zoneCity } from '@/lib/time'
import { monthWeekNumber } from '@/lib/event-submission/schedule'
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

/**
 * Time: how often, the day, the start, then how long. Under it the schedule reads back as the
 * class page's own when fact, and names the zone the times are in wherever that fact does not.
 */
export function TimeStep({
  draft,
  errors,
  onChange,
  listing,
  correction,
}: StepProps & {
  /** The draft as it will publish, read back in the summary line. */
  listing: Event
  /** A correction keeps the week the class started in when its day changes. */
  correction: boolean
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
  const length = draft.customEnd
    ? 'custom'
    : SESSION_LENGTHS.find((option) => option === minutes)?.toString()
  const repeating = draft.repeats !== 'once'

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

    return t(WEEK_NUMBER_KEYS[by === 'last' ? '-1' : monthWeekNumber(first)], { weekday })
  }

  return (
    <div className="flex flex-col gap-5">
      <InputField required label={t('submit.when.how_often')} name="submit-repeats">
        {/* Sized by its labels, as the weekday row below is: equal thirds cut a long
            `submit.when.weekly` the way equal sevenths cut a long day name. */}
        <ToggleGroup
          joined
          proportional
          options={REPEATS.map(({ value, key }) => ({ value, label: t(key) }))}
          size="md"
          type="single"
          value={draft.repeats}
          onChange={(value) => value && setRepeats(value as ListingRepeats)}
        />
      </InputField>

      {draft.repeats === 'weekly' && (
        <InputField
          required
          error={errors.weekdays && t('submit.errors.weekday')}
          label={t('submit.when.weekday_label')}
          name="submit-weekdays"
        >
          {/* Joined, as the filters' days are: seven gapped days fall under the 44px tap floor
              on a phone; flush, they keep it down to a 360px screen (#432). The abbreviation is
              the name (WCAG 2.5.3); `title` keeps the full day within a pointer's reach. */}
          <ToggleGroup
            joined
            proportional
            options={days.map((day) => {
              const index = WeekdaySchema.options.indexOf(day)

              return { value: day, label: names[index], title: longNames[index] }
            })}
            size="md"
            type="multiple"
            value={draft.weekdays}
            onChange={setDays}
          />
        </InputField>
      )}

      {/* A weekly class that already runs has a first date nobody needs to see again. A new one
          picks it from the dates its days fall on, so it waits for a day, and the first class
          cannot miss them. */}
      {!(draft.repeats === 'weekly' && (correction || draft.weekdays.length === 0)) && (
        <InputField
          required
          error={errors.firstDate && t('submit.errors.first_date')}
          help={draft.repeats === 'weekly' ? t('submit.when.first_help') : undefined}
          label={t(repeating ? 'submit.when.first_class' : 'submit.when.date')}
          name="submit-first-date"
        >
          {draft.repeats === 'weekly' ? (
            <Select
              options={firstDateOptions(draft.weekdays, today, draft.firstDate).map((date) => ({
                value: date,
                label: formatDate(date, formatLocale),
              }))}
              value={draft.firstDate}
              onChange={(firstDate) => onChange({ firstDate })}
            />
          ) : (
            <Input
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
          )}
        </InputField>
      )}

      {/* How long it runs, or for a one-off how many days, reads from its first date, so it waits
          for one and follows it. */}
      {isDate(draft.firstDate) && (
        <div className="flex flex-col gap-3">
          <Checkbox checked={draft.endsOn} onChange={(checked) => onChange({ endsOn: checked })}>
            {t(repeating ? 'submit.when.ends_toggle' : 'submit.when.multi_day')}
          </Checkbox>
          {draft.endsOn && (
            <DraftField
              required
              draft={draft}
              error={
                errors.endDate &&
                t(repeating ? 'submit.errors.last_date' : 'submit.errors.last_day')
              }
              field="endDate"
              input={{
                min: repeating
                  ? draft.firstDate
                  : DateTime.fromISO(draft.firstDate).plus({ days: 1 }).toISODate()!,
                type: 'date',
              }}
              label={t(repeating ? 'submit.when.last_class' : 'submit.when.last_day')}
              onChange={onChange}
            />
          )}
        </div>
      )}

      {draft.repeats === 'monthly' && monthlyOptions(draft.firstDate).length > 1 && (
        <InputField required label={t('submit.when.monthly_by')} name="submit-monthly-by">
          <ToggleGroup
            className="flex flex-col items-stretch"
            itemClassName="justify-start px-3"
            options={monthlyOptions(draft.firstDate).map((by) => ({
              value: by,
              label: monthlyLabel(by),
            }))}
            size="md"
            type="single"
            value={resolvedMonthlyBy(draft.firstDate, draft.monthlyBy)}
            onChange={(value) => value && onChange({ monthlyBy: value as MonthlyBy })}
          />
        </InputField>
      )}

      <DraftField
        required
        draft={draft}
        error={errors.startTime && t('submit.errors.start_time')}
        field="startTime"
        input={{ type: 'time' }}
        label={t('submit.when.start_time')}
        onChange={onChange}
        onSet={setStart}
      />

      {/* How long it runs is measured from the start, so it waits for one. */}
      {draft.startTime && (
        <>
          <InputField label={t('submit.when.duration')} name="submit-length">
            <ToggleGroup
              className="grid grid-cols-2 gap-2"
              options={[
                ...SESSION_LENGTHS.map((option) => ({
                  value: String(option),
                  label: t(LENGTH_KEYS[option]),
                })),
                { value: 'custom', label: t('submit.when.duration_custom') },
              ]}
              size="md"
              type="single"
              value={length ?? ''}
              onChange={(value) => {
                // Pressing the chosen length again takes it back: the class then shows a start only.
                if (!value) return onChange({ customEnd: false, endTime: '' })
                if (value === 'custom') return onChange({ customEnd: true })
                onChange({ customEnd: false, endTime: endAfter(draft.startTime, Number(value)) })
              }}
            />
          </InputField>

          {draft.customEnd && (
            <DraftField
              required
              draft={draft}
              error={errors.endTime && t('submit.errors.end_time')}
              field="endTime"
              help={
                minutes !== null && draft.endTime < draft.startTime
                  ? t('submit.when.overnight')
                  : undefined
              }
              input={{ type: 'time' }}
              label={t('submit.when.end_time')}
              onChange={onChange}
            />
          )}
        </>
      )}

      <ListingPreview>
        {listing.schedule && (
          <>
            <EventWhen event={listing} />
            {/* The when fact names the first session only, so the last one follows, as on Check. */}
            {draft.endsOn && isDate(draft.endDate) && (
              <p className="text-sm text-gray-11">
                {t(repeating ? 'submit.summary.last_line' : 'submit.summary.last_day_line', {
                  date: formatDate(draft.endDate, formatLocale),
                })}
              </p>
            )}
            {!strings.namesZone && (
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
