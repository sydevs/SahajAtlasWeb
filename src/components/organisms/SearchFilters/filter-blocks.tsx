import type { TranslationKey } from '@/types/i18next'
import type { ChoiceOption, IconType } from '@/components/atoms/props'

import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Moon, MoonStar, Sun, Sunrise } from 'lucide-react'
import clsx from 'clsx'

import { Disclosure } from '@/components/atoms/Disclosure'
import { Popover } from '@/components/atoms/Popover'
import { Input } from '@/components/atoms/Input'
import { ToggleGroup } from '@/components/atoms/ToggleGroup'
import { FieldTrigger } from '@/components/atoms/Select'
import { FieldContext, FieldGroup, useField } from '@/components/atoms/field-context'
import { InputField } from '@/components/molecules/InputField'
import { LanguagePicker } from '@/components/molecules/LanguagePicker'
import { useLocale } from '@/hooks/use-locale'
import { formatTimePeriods } from '@/lib'
import { weekdayNames } from '@/lib/time'
import {
  EVENT_CADENCES,
  type EventCadence,
  type EventFilters,
  type EventFormat,
  type FilterFacets,
  type TimePeriod,
  TIME_PERIODS,
  dateWindow,
  isDateRestricted,
  isTimeRestricted,
  shownGroups,
} from '@/lib/shape'

type FilterQuestionProps = {
  /** The question the filter asks. */
  label: string
  /** The input that answers it. */
  children: ReactNode
  /** The question has an answer, so its Clear shows. */
  active: boolean
  /** Resets just this question. */
  onClear: () => void
}

/**
 * One filter question: the shared field, with a Clear for its answer in the label's row. A filter
 * is neither needed nor optional, so the field draws no marker, and the Clear keeps its place,
 * hidden, while the answer is empty — `visibility: hidden` also takes it out of the tab order.
 */
export function FilterQuestion({ label, active, onClear, children }: FilterQuestionProps) {
  const { t } = useTranslation()

  return (
    <InputField
      unmarked
      action={
        <button
          data-vaul-no-drag
          className={clsx(
            'touch-target relative shrink-0 text-xs font-medium text-primary-11 focus-ring hover:underline',
            !active && 'invisible',
          )}
          type="button"
          onClick={onClear}
        >
          {t('filters.chrome.clear_question')}
        </button>
      }
      highlight={active}
      label={label}
    >
      {children}
    </InputField>
  )
}

/**
 * One part of a question saying for itself whether its answer is in use, where the question holds
 * two: a date range tints only the bound that is set.
 */
export function Highlight({ active, children }: { active: boolean; children: ReactNode }) {
  const field = useField()

  return <FieldContext value={{ ...field, highlight: active }}>{children}</FieldContext>
}

// How many languages still read better as one tap each than as a dropdown.
const INLINE_LANGUAGES = 4

// The single-select questions offer no "any": nothing selected means any.
// ⚠ Pressing the SELECTED option clears it: Radix fires `onValueChange('')` on deselect, and the
// `|| 'any'` below maps that to the sentinel the URL codec omits. A truthiness guard once
// swallowed it, leaving these questions settable but not unsettable from the control itself.
const FORMAT_OPTIONS: Exclude<EventFormat, 'any'>[] = ['offline', 'online']

const TIME_ICONS: Record<TimePeriod, IconType> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Moon,
  night: MoonStar,
}

type ChoicesProps = {
  /** An option with a `count` of zero is disabled, unless it is already chosen. */
  options: ChoiceOption[]
  /** Counts still disable an empty option, but are not printed (the week strip has no room). */
  hideCounts?: boolean
  /** Flush, as one segmented control, where a gap would take items under the 44px tap floor. */
  joined?: boolean
  className: string
  itemClassName?: string
} & (
  | { type: 'single'; value: string; onChange: (value: string) => void }
  | { type: 'multiple'; value: string[]; onChange: (value: string[]) => void }
)

/**
 * One question's options, each with its live count. An option that would leave no classes is
 * disabled, unless it is already chosen, so it can always be undone.
 */
function Choices({ options, hideCounts, ...rest }: ChoicesProps) {
  const chosen = (value: string) =>
    rest.type === 'single' ? rest.value === value : rest.value.includes(value)

  return (
    <ToggleGroup
      {...rest}
      options={options.map((option) => ({
        ...option,
        count: hideCounts ? undefined : option.count,
        disabled: option.count === 0 && !chosen(option.value),
      }))}
      size="md"
    />
  )
}

// Clamp a typed date into [min, max]. A native date input enforces min and max in its calendar UI
// but not for keyboard entry, so clamping on change keeps the URL — and the live counts read from
// it — in step with what the codec accepts, and the From/To pair out of a reversed range.
const clampDate = (value: string, min: string, max: string): string => {
  if (value < min) return min
  if (value > max) return max

  return value
}

function DateBound({
  label,
  value,
  min,
  max,
  highlight,
  onChange,
}: {
  label: string
  value: string
  min: string
  max: string
  highlight?: boolean
  onChange: (value: string | null) => void
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-11">
      {label}
      {/* iOS Safari gives a date field an intrinsic minimum width of its own, wider than half
          a phone sheet, so From and To overlapped and To ran off the edge. `appearance-none`
          drops it, and `min-w-0 w-full` lets the grid column decide. */}
      <Highlight active={Boolean(highlight)}>
        <Input
          className="w-full min-w-0 appearance-none px-2"
          max={max}
          min={min}
          type="date"
          value={value}
          onChange={(event) =>
            onChange(event.target.value ? clampDate(event.target.value, min, max) : null)
          }
        />
      </Highlight>
    </label>
  )
}

export type FilterBlockProps = {
  patch: (next: Partial<EventFilters>) => void
  /** Live counts and relevance. Without them every block but Language shows, with no numbers. */
  facets?: FilterFacets
  value: EventFilters
}

/**
 * The languages to offer: those classes in this scope use, most-used first, plus any already
 * chosen that this scope lacks, so every answer can still be undone.
 */
const languageOptions = ({ value, facets }: FilterBlockProps) => {
  const inScope = facets?.counts.languages ?? []

  return [
    ...inScope,
    ...value.languages
      .filter((code) => !inScope.some((option) => option.code === code))
      .map((code) => ({ code, count: 0 })),
  ]
}

/** The languages as a checkbox list with their counts (`LanguagePicker`). */
function LanguageCheckboxes(props: FilterBlockProps) {
  const { t } = useTranslation()

  return (
    <LanguagePicker
      aria-label={t('filters.language.label')}
      languages={languageOptions(props)}
      value={props.value.languages}
      onChange={(languages) => props.patch({ languages })}
    />
  )
}

/** Languages: one tap each when there are few, a dropdown of checkboxes when there are many. */
function LanguageChoices(props: FilterBlockProps) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()
  const { languages } = props.value
  const options = languageOptions(props)

  if (options.length <= INLINE_LANGUAGES) {
    return (
      <Choices
        className="grid grid-cols-2"
        itemClassName="justify-between gap-2 px-3"
        options={options.map((option) => ({
          value: option.code,
          label: languageLabel(option.code),
          count: option.count,
        }))}
        type="multiple"
        value={languages}
        onChange={(next) => props.patch({ languages: next })}
      />
    )
  }

  const selected = languages.map(languageLabel).join(', ')

  return (
    <FieldGroup>
      <Popover
        fullWidth
        aria-label={t('filters.language.label')}
        trigger={<FieldTrigger>{selected || t('filters.language.all')}</FieldTrigger>}
      >
        <div className="max-h-56 overflow-y-auto p-1">
          <LanguageCheckboxes {...props} />
        </div>
      </Popover>
    </FieldGroup>
  )
}

/** Frequency and Dates, folded away: most classes are weekly, so neither narrows much. */
export function MoreFilters({ value, patch, facets }: FilterBlockProps) {
  const { t } = useTranslation()
  const { cadence, dateRange } = value
  // The date picker is bounded to today through today plus 12 months, the window the URL codec
  // clamps to.
  const { min: dateMin, max: dateMax } = dateWindow()

  return (
    <Disclosure
      className="border-t-0"
      defaultOpen={cadence !== 'any' || isDateRestricted(dateRange)}
      title={t('filters.more.label')}
    >
      <div className="flex flex-col gap-5">
        {shownGroups(value, facets).cadence && (
          <FilterQuestion
            active={cadence !== 'any'}
            label={t('filters.cadence.label')}
            onClear={() => patch({ cadence: 'any' })}
          >
            <Choices
              className="grid grid-cols-2"
              itemClassName="gap-1.5"
              options={EVENT_CADENCES.map((option) => ({
                value: option,
                label: t(`filters.cadence.${option.toLowerCase()}` as TranslationKey),
                count: facets?.counts.cadence[option],
              }))}
              type="single"
              value={cadence}
              onChange={(next) => patch({ cadence: (next || 'any') as EventCadence })}
            />
          </FilterQuestion>
        )}
        <FilterQuestion
          active={isDateRestricted(dateRange)}
          label={t('filters.dates.label')}
          onClear={() => patch({ dateRange: { start: null, end: null } })}
        >
          <FieldGroup className="grid grid-cols-2 gap-2">
            <DateBound
              highlight={dateRange.start !== null}
              label={t('filters.dates.from')}
              max={dateRange.end ?? dateMax}
              min={dateMin}
              value={dateRange.start ?? ''}
              onChange={(start) => patch({ dateRange: { ...dateRange, start } })}
            />
            <DateBound
              highlight={dateRange.end !== null}
              label={t('filters.dates.to')}
              max={dateMax}
              min={dateRange.start ?? dateMin}
              value={dateRange.end ?? ''}
              onChange={(end) => patch({ dateRange: { ...dateRange, end } })}
            />
          </FieldGroup>
        </FilterQuestion>
      </div>
    </Disclosure>
  )
}

/** Online or in person. Absent where it cannot narrow this scope (`shownGroups`). */
export function FormatFilter({ value, patch, facets }: FilterBlockProps) {
  const { t } = useTranslation()
  const { format } = value

  if (!shownGroups(value, facets).format) return null

  return (
    <FilterQuestion
      active={format !== 'any'}
      label={t('filters.format.label')}
      onClear={() => patch({ format: 'any' })}
    >
      <Choices
        className="grid grid-cols-2"
        itemClassName="gap-1.5"
        options={FORMAT_OPTIONS.map((option) => ({
          value: option,
          label: t(`common.format.${option}`),
          count: facets?.counts.format[option],
        }))}
        type="single"
        value={format}
        onChange={(next) => patch({ format: (next || 'any') as EventFormat })}
      />
    </FilterQuestion>
  )
}

/** The days of the week, Monday first, in a strip of seven. */
export function DayFilter({ value, patch, facets }: FilterBlockProps) {
  const { t } = useTranslation()
  const { formatLocale } = useLocale()
  const { daysOfWeek } = value

  // ISO weekday 1 (Mon) through 7 (Sun), the store's day encoding.
  const weekdays = useMemo(() => {
    const short = weekdayNames(formatLocale, 'short')
    const long = weekdayNames(formatLocale)

    return short.map((label, index) => ({ value: index + 1, label, full: long[index] }))
  }, [formatLocale])

  if (!shownGroups(value, facets).days) return null

  return (
    <FilterQuestion
      active={daysOfWeek.length > 0}
      label={t('filters.days.label')}
      onClear={() => patch({ daysOfWeek: [] })}
    >
      {/* The abbreviation is the accessible name, not the full day: a name a viewer cannot see is
          one a speech-input viewer cannot say (WCAG 2.5.3). `title` keeps the full name in reach.
          ⚠ Joined: seven gapped days measured 39px wide each at a 390px screen, under the 44px tap
          floor (#432); flush, they keep it down to a 360px phone.
          ⚠ A grid track, not a natural width, so the item's own 45px floor must go: at 390px the
          track is 44.3px, a 45px item overruns it, and that overrun plus the `-ms-px` border
          collapse hands two columns to its neighbour; the row claws back 4px of each gutter, so a
        track clears 45 on a 360px phone. */}
      <Choices
        hideCounts
        joined
        className="-mx-1 grid grid-cols-7"
        itemClassName="min-w-0 px-0 pointer-coarse:min-w-0"
        options={weekdays.map((day) => ({
          value: String(day.value),
          label: day.label,
          count: facets?.counts.days[day.value],
          title: day.full,
        }))}
        type="multiple"
        value={daysOfWeek.map(String)}
        onChange={(next) => patch({ daysOfWeek: next.map(Number) })}
      />
    </FilterQuestion>
  )
}

/** The times of day, each with its hours in faded text. */
export function TimeFilter({ value, patch, facets }: FilterBlockProps) {
  const { t } = useTranslation()
  const { formatLocale } = useLocale()
  const { timeOfDay } = value
  const counts = facets?.counts

  if (!shownGroups(value, facets).time) return null

  // Night is offered only while some class here starts in it, hidden rather than greyed: in
  // practice that is online classes from far-off time zones. A listing with no times counts in
  // every time of day, so it is no reason to offer Night. A chosen Night stays, so it can be undone.
  const startsAtNight = counts ? counts.time.night - counts.timeless : 0
  const timePeriods = TIME_PERIODS.filter(
    (period) => period !== 'night' || timeOfDay.includes(period) || startsAtNight > 0,
  )

  return (
    <FilterQuestion
      active={isTimeRestricted(timeOfDay)}
      label={t('filters.time.label')}
      onClear={() => patch({ timeOfDay: [] })}
    >
      <Choices
        className="grid grid-cols-1"
        itemClassName="justify-start gap-2.5 px-4 [&>span:last-child]:ms-auto"
        options={timePeriods.map((period) => ({
          value: period,
          icon: TIME_ICONS[period],
          label: t(`filters.time.${period}`),
          hint: formatTimePeriods(formatLocale, [period]),
          count: counts?.time[period],
        }))}
        type="multiple"
        value={timeOfDay}
        onChange={(next) => patch({ timeOfDay: next as TimePeriod[] })}
      />
    </FilterQuestion>
  )
}

/**
 * The languages classes here are held in. Absent where they share one (`shownGroups`). `menu` is
 * the checkbox list alone, for a menu already named Class language.
 */
export function LanguageFilter({
  layout = 'form',
  ...props
}: FilterBlockProps & { layout?: 'form' | 'menu' }) {
  const { t } = useTranslation()
  const { value, patch, facets } = props

  if (!shownGroups(value, facets).languages) return null
  if (layout === 'menu') return <LanguageCheckboxes {...props} />

  return (
    <FilterQuestion
      active={value.languages.length > 0}
      label={t('filters.language.label')}
      onClear={() => patch({ languages: [] })}
    >
      <LanguageChoices {...props} />
    </FilterQuestion>
  )
}
