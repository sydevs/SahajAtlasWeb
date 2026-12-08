import type { OfferedPlace } from '@/hooks/use-offered-place'
import type { TranslationKey } from '@/types/i18next'

import { type ReactNode, useMemo } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { MapPin, Moon, MoonStar, Sun, Sunrise } from 'lucide-react'

import { Disclosure } from '@/components/atoms/Disclosure'
import { Dropdown } from '@/components/atoms/Dropdown'
import { Input } from '@/components/atoms/Input'
import { ToggleGroup, ToggleGroupItem } from '@/components/atoms/ToggleGroup'
import { FieldTrigger } from '@/components/atoms/Select'
import { CheckboxGroup } from '@/components/molecules/CheckboxGroup'
import { type FieldControlProps, FormField } from '@/components/molecules/FormField'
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

// How many languages still read better as one tap each than as a dropdown.
const INLINE_LANGUAGES = 4

// The single-select questions offer no "any": nothing selected means any.
// ⚠ Pressing the SELECTED option clears it: Radix fires `onValueChange('')` on deselect, and the
// `|| 'any'` below maps that to the sentinel the URL codec omits. A truthiness guard once
// swallowed it, leaving these questions settable but not unsettable from the control itself.
const FORMAT_OPTIONS: Exclude<EventFormat, 'any'>[] = ['offline', 'online']

const TIME_ICONS: Record<TimePeriod, ReactNode> = {
  morning: <Sunrise aria-hidden className="shrink-0" size={18} />,
  afternoon: <Sun aria-hidden className="shrink-0" size={18} />,
  evening: <Moon aria-hidden className="shrink-0" size={18} />,
  night: <MoonStar aria-hidden className="shrink-0" size={18} />,
}

/** A quiet live count beside an option. It takes the option's colour once selected. */
function OptionCount({ count }: { count: number | undefined }) {
  if (count === undefined) return null

  return (
    <span className="text-xs font-normal text-gray-11 tabular-nums in-data-[state=on]:text-inherit">
      {count}
    </span>
  )
}

function Hint({ text }: { text: string }) {
  return (
    <span className="truncate text-xs font-normal text-gray-11 in-data-[state=on]:text-inherit">
      {text}
    </span>
  )
}

type Choice = {
  value: string
  label: ReactNode
  /** A glyph before the label. */
  icon?: ReactNode
  /** Faded text after the label, such as the hours a time of day means. */
  hint?: string
  count?: number
  title?: string
}

type ChoicesProps = {
  control: FieldControlProps
  options: Choice[]
  className: string
  itemClassName?: string
  /** Counts still disable an empty option, but are not printed (the week strip has no room). */
  hideCounts?: boolean
  /** Flush, as one segmented control, where a gap would take items under the 44px tap floor. */
  joined?: boolean
  /** Each hint on its own line under the label, where the row is too narrow for both. */
  hintBelow?: boolean
} & (
  | { type: 'single'; value: string; onValueChange: (value: string) => void }
  | { type: 'multiple'; value: string[]; onValueChange: (value: string[]) => void }
)

/**
 * One question's options, each with its live count. An option that would leave no classes is
 * disabled, unless it is already chosen, so it can always be undone.
 */
function Choices({
  control,
  options,
  className,
  itemClassName,
  hideCounts,
  joined,
  hintBelow,
  ...selection
}: ChoicesProps) {
  const chosen = (value: string) =>
    selection.type === 'single' ? selection.value === value : selection.value.includes(value)

  return (
    <ToggleGroup {...control} {...selection} className={className} joined={joined} size="md">
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          className={itemClassName}
          disabled={option.count === 0 && !chosen(option.value)}
          title={option.title}
          value={option.value}
        >
          {option.icon}
          {hintBelow ? (
            <span className="flex min-w-0 flex-col items-start">
              {option.label}
              {option.hint && <Hint text={option.hint} />}
            </span>
          ) : (
            <>
              {option.label}
              {option.hint && <Hint text={option.hint} />}
            </>
          )}
          {!hideCounts && <OptionCount count={option.count} />}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

type QuestionProps = {
  name: string
  label: string
  /** The field has an answer, so its Clear shows. */
  active: boolean
  onClear: () => void
  children: (control: FieldControlProps) => ReactNode
}

/** One filter question: a `FormField` fieldset, named by its legend, with a Clear for its answer. */
function Question({ name, label, active, onClear, children }: QuestionProps) {
  const { t } = useTranslation()

  return (
    <FormField
      filter
      as="fieldset"
      clear={{ label: t('filters.chrome.clear_question'), active, onClear }}
      label={label}
      name={name}
    >
      {children}
    </FormField>
  )
}

// Clamp a typed date into [min, max]. A native date input enforces min
// and max in its calendar UI, but not for keyboard entry. So this clamps
// on change. That keeps the URL, and the live counts read from it, in
// step with what the codec accepts, and keeps the From/To pair from
// being typed into a reversed range.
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
      <Input
        className="w-full min-w-0 appearance-none px-2"
        highlight={highlight}
        max={max}
        min={min}
        type="date"
        value={value}
        onChange={(event) =>
          onChange(event.target.value ? clampDate(event.target.value, min, max) : null)
        }
      />
    </label>
  )
}

export type FilterBlockProps = {
  value: EventFilters
  patch: (next: Partial<EventFilters>) => void
  /** Live counts and relevance. Without them every block but Language shows, with no numbers. */
  facets?: FilterFacets
  /**
   * The narrow form beside the list: online or in person in a column, Day and Language as
   * dropdowns, the time of day folded into "More filters", and the dates stacked.
   */
  compact?: boolean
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

/** The languages as a checkbox list with their counts (`CheckboxGroup`). */
function LanguageCheckboxes(props: FilterBlockProps) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()

  return (
    <CheckboxGroup
      aria-label={t('filters.language.label')}
      options={languageOptions(props).map((option) => ({
        value: option.code,
        label: languageLabel(option.code),
        count: option.count,
        disabled: option.count === 0,
      }))}
      searchLabel={t('filters.a11y.search_languages')}
      value={props.value.languages}
      onChange={(languages) => props.patch({ languages })}
    />
  )
}

/**
 * Languages: one tap each when there are few, a dropdown of checkboxes when there are many, or
 * always the dropdown where the form must stay narrow.
 */
function LanguageChoices({ control, ...props }: FilterBlockProps & { control: FieldControlProps }) {
  const { t } = useTranslation()
  const { languageLabel } = useLocale()
  const { languages } = props.value
  const options = languageOptions(props)

  if (!props.compact && options.length <= INLINE_LANGUAGES) {
    return (
      <Choices
        className="grid grid-cols-2"
        control={control}
        itemClassName="justify-between gap-2 px-3"
        options={options.map((option) => ({
          value: option.code,
          label: <span className="truncate">{languageLabel(option.code)}</span>,
          count: option.count,
        }))}
        type="multiple"
        value={languages}
        onValueChange={(next) => props.patch({ languages: next })}
      />
    )
  }

  const selected = languages.map(languageLabel).join(', ')

  return (
    <Dropdown
      fullWidth
      aria-label={t('filters.language.label')}
      role="dialog"
      trigger={
        <FieldTrigger highlight={languages.length > 0}>
          {selected || t('filters.language.all')}
        </FieldTrigger>
      }
    >
      <div className="max-h-56 overflow-y-auto p-1">
        <LanguageCheckboxes {...props} />
      </div>
    </Dropdown>
  )
}

/**
 * Frequency and Dates, folded away: most classes are weekly, so neither narrows much. `compact` is
 * for a narrow form: the time of day folds in with them, and the two dates stack.
 */
export function MoreFilters({ value, patch, facets, compact = false }: FilterBlockProps) {
  const { t } = useTranslation()
  const { cadence, dateRange } = value
  // The date picker is bounded to today through today plus 12 months, the window the URL codec
  // clamps to.
  const { min: dateMin, max: dateMax } = dateWindow()

  return (
    <Disclosure
      className="border-t-0"
      defaultOpen={
        cadence !== 'any' ||
        isDateRestricted(dateRange) ||
        (compact && isTimeRestricted(value.timeOfDay))
      }
      title={t('filters.more.label')}
    >
      <div className="flex flex-col gap-5">
        {compact && <TimeFilter compact facets={facets} patch={patch} value={value} />}
        {shownGroups(value, facets).cadence && (
          <Question
            active={cadence !== 'any'}
            label={t('filters.cadence.label')}
            name="filter-cadence"
            onClear={() => patch({ cadence: 'any' })}
          >
            {(control) => (
              <Choices
                className="grid grid-cols-2"
                control={control}
                itemClassName="gap-1.5"
                options={EVENT_CADENCES.map((option) => ({
                  value: option,
                  label: t(`filters.cadence.${option.toLowerCase()}` as TranslationKey),
                  count: facets?.counts.cadence[option],
                }))}
                type="single"
                value={cadence}
                onValueChange={(next) => patch({ cadence: (next || 'any') as EventCadence })}
              />
            )}
          </Question>
        )}
        <Question
          active={isDateRestricted(dateRange)}
          label={t('filters.dates.label')}
          name="filter-dates"
          onClear={() => patch({ dateRange: { start: null, end: null } })}
        >
          {() => (
            <div className={compact ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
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
            </div>
          )}
        </Question>
      </div>
    </Disclosure>
  )
}

/**
 * The place the results are narrowed to, as one pressed choice. Pressing it, or the question's
 * Clear, takes the place back and widens the results; the choice stays, unpressed, to press again
 * (`useOfferedPlace`). Its caller shows it only where the place is the visitor's own answer
 * (`useFilterEditor`'s `answeredPlace`): a place page's place is the page.
 */
export function PlaceFilter({
  patch,
  facets,
  compact = false,
  place,
}: FilterBlockProps & { place: OfferedPlace }) {
  const { t } = useTranslation()

  return (
    <Question
      active={place.pressed}
      label={t('filters.place.label')}
      name="filter-place"
      onClear={() => patch({ region: null })}
    >
      {(control) => (
        <Choices
          className="grid grid-cols-1"
          control={control}
          itemClassName={clsx(
            'justify-start gap-2.5 px-4 [&>span:last-child]:ms-auto',
            compact && 'h-auto py-1.5',
          )}
          options={[
            {
              value: place.slug,
              icon: <MapPin aria-hidden className="shrink-0" size={18} />,
              label: <span className="truncate">{place.name}</span>,
              // Let go, the totals are the world's, not the place's, so it counts nothing.
              count: place.pressed ? facets?.counts.total : undefined,
            },
          ]}
          type="single"
          value={place.pressed ? place.slug : ''}
          onValueChange={(next) => patch({ region: next || null })}
        />
      )}
    </Question>
  )
}

/**
 * Online or in person. Absent where it cannot narrow this scope (`shownGroups`). `compact` puts
 * the two in a column, each count at its row's end.
 */
export function FormatFilter({ value, patch, facets, compact = false }: FilterBlockProps) {
  const { t } = useTranslation()
  const { format } = value

  if (!shownGroups(value, facets).format) return null

  return (
    <Question
      active={format !== 'any'}
      label={t('filters.format.label')}
      name="filter-format"
      onClear={() => patch({ format: 'any' })}
    >
      {(control) => (
        <Choices
          className={compact ? 'grid grid-cols-1' : 'grid grid-cols-2'}
          control={control}
          itemClassName={
            compact ? 'justify-start gap-2.5 px-4 [&>span:last-child]:ms-auto' : 'gap-1.5'
          }
          options={FORMAT_OPTIONS.map((option) => ({
            value: option,
            label: t(`common.format.${option}`),
            count: facets?.counts.format[option],
          }))}
          type="single"
          value={format}
          onValueChange={(next) => patch({ format: (next || 'any') as EventFormat })}
        />
      )}
    </Question>
  )
}

/**
 * The days of the week, Monday first: a strip of seven, or — `compact` — one field that names
 * the days chosen and opens a checkbox list.
 */
export function DayFilter({ value, patch, facets, compact = false }: FilterBlockProps) {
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

  if (compact) {
    const chosen = weekdays.filter((day) => daysOfWeek.includes(day.value))
    const summary = chosen.length === 1 ? chosen[0].full : chosen.map((day) => day.label).join(', ')

    return (
      <Question
        active={daysOfWeek.length > 0}
        label={t('filters.days.label')}
        name="filter-days"
        onClear={() => patch({ daysOfWeek: [] })}
      >
        {() => (
          <Dropdown
            fullWidth
            aria-label={t('filters.days.label')}
            role="dialog"
            trigger={
              <FieldTrigger highlight={chosen.length > 0}>
                {summary || t('filters.days.any')}
              </FieldTrigger>
            }
          >
            <div className="p-1">
              <CheckboxGroup
                aria-label={t('filters.days.label')}
                options={weekdays.map((day) => ({
                  value: String(day.value),
                  label: day.full,
                  count: facets?.counts.days[day.value],
                  disabled: facets?.counts.days[day.value] === 0,
                }))}
                // Seven never reach the length that shows the list's search box.
                searchLabel={t('filters.days.label')}
                value={daysOfWeek.map(String)}
                onChange={(next) => patch({ daysOfWeek: next.map(Number).sort((a, b) => a - b) })}
              />
            </div>
          </Dropdown>
        )}
      </Question>
    )
  }

  return (
    <Question
      active={daysOfWeek.length > 0}
      label={t('filters.days.label')}
      name="filter-days"
      onClear={() => patch({ daysOfWeek: [] })}
    >
      {(control) => (
        // The abbreviation is the accessible name, not the full day: a name a viewer cannot
        // see is one a speech-input viewer cannot say (WCAG 2.5.3). `title` keeps the full
        // name within reach of a pointer.
        // ⚠ Joined: seven gapped days measured 39px wide each at a 390px screen, under the
        // 44px tap floor (#432); flush, they keep it down to a 360px phone.
        // ⚠ A grid track, not a natural width, so the item's own 45px floor must go: at 390px
        // the track is 44.3px, the 45px item overruns it, and that overrun plus the `-ms-px`
        // border collapse hands two columns to the neighbour — every day but Sunday then
        // answers to 43px. The row claws back 4px of each gutter instead, so a track clears 45
        // on a 360px phone and the collapse costs the one column the atom budgets for.
        <Choices
          hideCounts
          joined
          className="-mx-1 grid grid-cols-7"
          control={control}
          itemClassName="min-w-0 px-0 pointer-coarse:min-w-0"
          options={weekdays.map((day) => ({
            value: String(day.value),
            label: day.label,
            count: facets?.counts.days[day.value],
            title: day.full,
          }))}
          type="multiple"
          value={daysOfWeek.map(String)}
          onValueChange={(next) => patch({ daysOfWeek: next.map(Number) })}
        />
      )}
    </Question>
  )
}

/** The times of day, each with its hours in faded text: under the name where `compact`. */
export function TimeFilter({ value, patch, facets, compact = false }: FilterBlockProps) {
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
    <Question
      active={isTimeRestricted(timeOfDay)}
      label={t('filters.time.label')}
      name="filter-time"
      onClear={() => patch({ timeOfDay: [] })}
    >
      {(control) => (
        <Choices
          className="grid grid-cols-1"
          control={control}
          hintBelow={compact}
          itemClassName={clsx(
            'justify-start gap-2.5 px-4 [&>span:last-child]:ms-auto',
            compact && 'h-auto py-1.5',
          )}
          options={timePeriods.map((period) => ({
            value: period,
            icon: TIME_ICONS[period],
            label: t(`filters.time.${period}`),
            hint: formatTimePeriods(formatLocale, [period]),
            count: counts?.time[period],
          }))}
          type="multiple"
          value={timeOfDay}
          onValueChange={(next) => patch({ timeOfDay: next as TimePeriod[] })}
        />
      )}
    </Question>
  )
}

/**
 * The languages classes here are held in. Shown wherever they have one, even only one, since it
 * then says which. `menu` is the checkbox list alone, for a menu already named Language;
 * `compact` keeps the form's field always a dropdown.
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
    <Question
      active={value.languages.length > 0}
      label={t('filters.language.label')}
      name="filter-languages"
      onClear={() => patch({ languages: [] })}
    >
      {(control) => <LanguageChoices {...props} control={control} />}
    </Question>
  )
}
