import { type ReactNode, type Ref, useId, useLayoutEffect, useState } from 'react'
import { ChevronDown, Funnel, PanelRightClose, X } from 'lucide-react'
import clsx from 'clsx'

import { Button } from '@/components/atoms/Button'
import { Dropdown } from '@/components/atoms/Dropdown'
import { HoverLabel } from '@/components/atoms/HoverLabel'
import { Modal, ModalBody, ModalContent, ModalFooter } from '@/components/atoms/Modal'
import {
  DayFilter,
  LanguageFilter,
  MoreFilters,
  SearchFilters,
  TimeFilter,
} from '@/components/organisms/SearchFilters'
import { useFilterCounts, useFilterScope } from '@/hooks/use-filter-counts'
import { useFilterEditor } from '@/hooks/use-filter-editor'
import { useFilterLabels } from '@/hooks/use-filter-labels'
import { useFilterRecovery } from '@/hooks/use-filter-recovery'
import { useEventFilters } from '@/hooks/use-filters'
import { useLocale } from '@/hooks/use-locale'
import {
  type EventFilters,
  activeFilterCount,
  hasActiveFilters,
  isDateRestricted,
  scopeOffers,
} from '@/lib/shape'

/** The parts of an answer that are set, as one line: "Tue, Wed · Evening". */
const summarize = (parts: (string | null | undefined)[]): string =>
  parts.filter(Boolean).join(' · ')

type Menu = 'when' | 'language'

type Variant = 'inline' | 'floating'

// Floating over the map, a button is lifted off it; inline in a toolbar it sits with the toolbar's
// own controls, smaller and unlifted. Filled, it takes the primary fill either way.
const buttonLook = (variant: Variant, filled: boolean) =>
  variant === 'floating'
    ? ({ variant: 'floating', size: 'md', color: filled ? 'primary' : 'neutral' } as const)
    : ({
        variant: filled ? 'solid' : 'bordered',
        size: 'sm',
        color: filled ? 'primary' : 'neutral',
      } as const)

// How many answers a button names before it counts them instead.
const MAX_NAMED = 2

export type FilterMenusProps = {
  /**
   * `inline` (default): smaller bordered buttons in a view's toolbar, such as the calendar's.
   * `floating`: buttons lifted off the map, in Mapbox's control corner (`MapCorner`).
   */
  variant?: Variant
  /**
   * Inline only: the row on one line where it fits its box, and one Filters button opening every
   * question in a modal where it would wrap. Laid out for the inline embed's toolbar: at the
   * start where the embed stacks (a phone), at the end beside a list. The inline toolbar's row (`InlineColumns`).
   */
  fit?: boolean
}

/**
 * One button's menu. It mounts only while open, so the live counts are taken only while someone is
 * choosing; the closed buttons need none.
 */
function MenuBody({
  menu,
  value,
  onChange,
}: {
  menu: Menu
  value: EventFilters
  onChange: (next: EventFilters) => void
}) {
  const facets = useFilterCounts(value)
  const block = {
    value,
    facets,
    patch: (next: Partial<EventFilters>) => onChange({ ...value, ...next }),
  }

  return (
    <>
      {menu === 'when' && (
        <>
          <DayFilter {...block} />
          <TimeFilter {...block} />
          <MoreFilters {...block} />
        </>
      )}
      {menu === 'language' && <LanguageFilter {...block} layout="menu" />}
    </>
  )
}

/**
 * One filter button and its menu, which opens under the button's end edge so it stays on the
 * map's side, clear of the list. A screen reader hears the question before the answer.
 */
function FilterMenu({
  label,
  summary,
  filled = summary !== '',
  variant,
  children,
}: {
  label: string
  summary: string
  filled?: boolean
  variant: Variant
  children: ReactNode
}) {
  return (
    <Dropdown
      fitHeight
      align="end"
      aria-label={label}
      role="dialog"
      trigger={(props) => (
        <Button
          {...props}
          {...buttonLook(variant, filled)}
          className={clsx('max-w-56', variant === 'inline' && !filled && 'border-gray-6')}
          radius="full"
        >
          <span className="min-w-0 truncate">
            {summary ? (
              <>
                <span className="sr-only">{label}: </span>
                {summary}
              </>
            ) : (
              label
            )}
          </span>
          <ChevronDown aria-hidden className="shrink-0 opacity-70" size={16} />
        </Button>
      )}
    >
      <div className="flex min-h-0 w-[320px] flex-col gap-5 overflow-y-auto rounded-lg bg-background p-4 text-foreground">
        {children}
      </div>
    </Dropdown>
  )
}

/**
 * The Filters button a toolbar shows where the row would not fit, and the modal it opens: the
 * filter drawer's questions and footer, writing the URL on every tap as the row does. Closing
 * leaves the visitor on the list the answers already narrowed.
 */
function FilterPanelButton() {
  const { t } = useLocale()
  const { filters: value, write: onChange, clear: onClear } = useFilterEditor('buttons')
  const [open, setOpen] = useState(false)
  const { count, label } = useFiltersLabel()

  return (
    <>
      <Button
        {...buttonLook('inline', count > 0)}
        className={clsx(count === 0 && 'border-gray-6')}
        radius="full"
        onClick={() => setOpen(true)}
      >
        <Funnel aria-hidden size={16} />
        <span className="literal-count">{label}</span>
      </Button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent closeLabel={t('common.chrome.close')} title={t('filters.chrome.title')}>
          {/* Mounted only while open, so the live counts are taken only while someone chooses. */}
          <FilterPanel
            value={value}
            onChange={onChange}
            onClear={onClear}
            onDone={() => setOpen(false)}
          />
        </ModalContent>
      </Modal>
    </>
  )
}

/**
 * Every question at once, over a foot that clears them or names the answer to remove. With
 * `onDone` the foot also closes onto the classes; the side panel has none, since the list it
 * narrows is already beside it. `compact` is the side panel's narrower form (`SearchFilters`).
 */
function FilterPanel({
  value,
  onChange,
  onClear,
  onDone,
  compact,
}: {
  value: EventFilters
  onChange: (next: EventFilters) => void
  onClear: () => void
  onDone?: () => void
  compact?: boolean
}) {
  const { t } = useLocale()
  const facets = useFilterCounts(value)
  const count = facets?.counts.total
  const answered = hasActiveFilters({ ...value, region: null })
  const removal = useFilterRecovery(value, count === 0 ? facets?.recovery : undefined, onChange)
  // Nothing matches, and removing any one answer still finds nothing: Clear is the way out.
  const clearLeads = count === 0 && !removal
  const done = !removal && !clearLeads && onDone

  return (
    <>
      <ModalBody className="pb-4">
        <SearchFilters compact={compact} facets={facets} value={value} onChange={onChange} />
      </ModalBody>
      {/* Beside the list, with nothing chosen and classes to show, the foot has nothing to say. */}
      {(count === 0 || answered || removal || done) && (
        <ModalFooter className="flex-wrap items-center">
          {count === 0 && (
            <p className="w-full text-sm text-foreground" role="status">
              {t('filters.chrome.no_match')}
            </p>
          )}
          {answered && (
            <Button
              className={clearLeads ? 'flex-1' : undefined}
              color={clearLeads ? 'primary' : 'neutral'}
              variant={clearLeads ? 'solid' : 'flat'}
              onClick={onClear}
            >
              {t('filters.chrome.clear')}
            </Button>
          )}
          {removal && (
            <Button className="min-w-0 flex-1" color="primary" onClick={removal.apply}>
              <span className="truncate">{removal.label}</span>
            </Button>
          )}
          {done && (
            <Button
              className="flex-1"
              color={answered ? 'primary' : 'neutral'}
              variant={answered ? 'solid' : 'flat'}
              onClick={done}
            >
              {answered && count !== undefined
                ? t('filters.chrome.show_classes', { count })
                : t('common.chrome.close')}
            </Button>
          )}
        </ModalFooter>
      )}
    </>
  )
}

/**
 * "Filters", counting the answers once there are some: "Filters (2)". The place a list is scoped
 * to is not one: the place search asks it, and no filter offers to undo it.
 */
function useFiltersLabel() {
  const { t } = useLocale()
  const count = activeFilterCount({ ...useEventFilters(), region: null })

  return {
    count,
    label: count > 0 ? `${t('filters.chrome.title')} (${count})` : t('filters.chrome.title'),
  }
}

/**
 * Every filter question open at once beside the inline list, for a page that asks for them there:
 * framed over the map's right side (`filters=side`), or `bare` in a column of its own
 * (`filters=column`). Each tap applies at once, as the buttons' do, and the list beside the map is
 * what they narrow, so the foot only clears. With `onHide`, a quiet Hide in its corner folds it
 * away (`FilterSideButton` brings it back).
 */
export function FilterSidePanel({
  bare,
  className,
  onHide,
  hideRef,
}: {
  bare?: boolean
  className?: string
  onHide?: () => void
  hideRef?: Ref<HTMLButtonElement>
}) {
  const { t } = useLocale()
  const { filters: value, write: onChange, clear: onClear } = useFilterEditor('buttons')
  const titleId = useId()
  const hideId = useId()

  return (
    <aside
      aria-labelledby={titleId}
      className={clsx(
        'flex flex-col text-foreground',
        // Bare, the questions keep the inset their scroll box needs to show a focus ring, and
        // bleed it back out so their text lines up with the column's edges.
        bare ? '-mx-4' : 'rounded-2xl border border-divider bg-background shadow-lg',
        className,
      )}
    >
      <div
        className={clsx(
          'flex shrink-0 items-center justify-between gap-2 ps-4 pb-1',
          onHide ? 'pe-2 pt-2' : 'pe-4',
          !bare && !onHide && 'pt-3',
        )}
      >
        <p className="text-base font-semibold" id={titleId}>
          {t('filters.chrome.title')}
        </p>
        {onHide && (
          <Button
            ref={hideRef}
            // "Hide Filters": the word alone would not say what goes.
            aria-labelledby={`${hideId} ${titleId}`}
            color="neutral"
            size="sm"
            variant="ghost"
            onClick={onHide}
          >
            <PanelRightClose aria-hidden className="rtl:-scale-x-100" size={16} />
            <span id={hideId}>{t('filters.chrome.hide')}</span>
          </Button>
        )}
      </div>
      <FilterPanel compact value={value} onChange={onChange} onClear={onClear} />
    </aside>
  )
}

/**
 * The side panel folded away: a Filters button over the map, counting the answers, that opens it
 * again. In the map's control corner, so the credits stay under it.
 */
export function FilterSideButton({
  onShow,
  ref,
}: {
  onShow: () => void
  ref?: Ref<HTMLButtonElement>
}) {
  const { count, label } = useFiltersLabel()

  return (
    <Button
      ref={ref}
      color={count > 0 ? 'primary' : 'neutral'}
      radius="full"
      size="sm"
      variant="floating"
      onClick={onShow}
    >
      <Funnel aria-hidden size={16} />
      <span className="literal-count">{label}</span>
    </Button>
  )
}

/**
 * The filters on a computer: Online, pressed to show only online classes, then When and Language,
 * each a button whose menu asks the phone's own questions (`shownGroups`) from the same blocks.
 * Where is the place search's question, not theirs. They read and write the URL
 * (`useFilterEditor`), and every tap applies at once. A button with an answer is filled and names
 * it ("Tue · Evening").
 */
export function FilterMenus({ variant = 'inline', fit = false }: FilterMenusProps) {
  const { t } = useLocale()
  const { filters: value, write: onChange, clear: onClear } = useFilterEditor('buttons')
  const scope = useFilterScope(value)
  const labels = useFilterLabels(value)
  const menu = { value, onChange }

  const whenCount =
    value.daysOfWeek.length +
    value.timeOfDay.length +
    Number(value.cadence !== 'any') +
    Number(isDateRestricted(value.dateRange))
  // Past two answers a button names how many, not which: a list would not fit it.
  const whenSummary =
    whenCount > MAX_NAMED
      ? t('filters.when.count', { count: whenCount })
      : summarize([labels.days, labels.time, labels.cadence, labels.dates])
  const offers = scopeOffers(value, scope ?? [])
  // In person is not offered here, though a link or the phone's Filters can ask for it: then
  // Online stays unpressed, and Clear undoes it.
  const online = value.format === 'online'

  // Clear leads a row that ends on the right, in either variant, so its arrival moves nothing
  // already there (a button whose menu is open must not slide out from under the pointer), and in
  // a toolbar it is not read as the view's own close button in the corner. A fitted row starts on
  // the left where the embed stacks, so there Clear ends it instead, for the same reason.
  const clear = hasActiveFilters({ ...value, region: null }) && (
    <span className={clsx('flex', fit && '@max-sy-cols:order-last')}>
      <HoverLabel text={t('filters.chrome.clear')}>
        <Button
          isIconOnly
          {...buttonLook(variant, false)}
          aria-label={t('filters.chrome.clear')}
          className={clsx(variant === 'inline' && 'border-gray-6')}
          radius="full"
          onClick={onClear}
        >
          <X aria-hidden size={variant === 'floating' ? 18 : 16} />
        </Button>
      </HoverLabel>
    </span>
  )

  const row = (
    <div
      aria-label={t('filters.chrome.title')}
      // On the map the row is part of Mapbox's control corner (`MapCorner`), which places it.
      // ⚠ Its widest is the map (`100cqw`, the map is the size container) less the side panel
      // (`DRAWER_W_PX`, its 16px inset and a 16px gap) and the control corner's own 16px margin,
      // so it wraps rather than running under the panel. `font-sans` undoes the map's own Helvetica.
      className={clsx(
        'flex items-center justify-end gap-2',
        fit ? 'flex-nowrap' : 'flex-wrap',
        variant === 'floating' && 'max-w-[calc(100cqw-var(--sy-drawer-w,384px)-48px)] font-sans',
      )}
      role="group"
    >
      {clear}
      {offers.format && (
        <Button
          {...buttonLook(variant, online)}
          aria-pressed={online}
          className={clsx(variant === 'inline' && !online && 'border-gray-6')}
          radius="full"
          onClick={() => onChange({ ...value, format: online ? 'any' : 'online' })}
        >
          {t('common.format.online')}
        </Button>
      )}
      <FilterMenu label={t('filters.when.label')} summary={whenSummary} variant={variant}>
        <MenuBody {...menu} menu="when" />
      </FilterMenu>
      {offers.languages && (
        <FilterMenu
          label={t('filters.language.label')}
          summary={
            value.languages.length > MAX_NAMED
              ? t('filters.language.count', { count: value.languages.length })
              : labels.languages
          }
          variant={variant}
        >
          <MenuBody {...menu} menu="language" />
        </FilterMenu>
      )}
    </div>
  )

  return fit ? <FitOrCollapse collapsed={<FilterPanelButton />} row={row} /> : row
}

/**
 * The row where it fits its box on one line, and the one Filters button where it would not, so
 * the toolbar never wraps. What fits is a question of the row's own width, which its answers
 * change ("Tue, Wed · Evening"), so no container breakpoint can ask it: a hidden copy of the row,
 * at its natural width, is measured against the box, and says when there is room again once the
 * button has taken the row's place. Measured in a layout effect, so no frame shows the wrong one.
 */
function FitOrCollapse({ row, collapsed }: { row: ReactNode; collapsed: ReactNode }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [probe, setProbe] = useState<HTMLDivElement | null>(null)
  const [fits, setFits] = useState(true)

  useLayoutEffect(() => {
    if (!box || !probe) return
    const read = () => setFits(probe.offsetWidth <= box.clientWidth)

    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)

    observer.observe(box)
    observer.observe(probe)

    return () => observer.disconnect()
  }, [box, probe])

  return (
    // ⚠ Inline-size containment, so the box's width is only what its parent leaves it: sized by
    // its content, the one-line row would be the toolbar's narrowest width, and the page would
    // widen to hold it. Not `contain: layout`, which would re-parent the fixed layer. Over a map
    // strip as wide as the page, on a phone, it starts at its left edge, where the list below
    // starts; beside a list, it ends over the map's right.
    <div
      ref={setBox}
      className="relative flex min-w-0 flex-1 justify-start [contain:inline-size] @min-sy-cols:justify-end"
    >
      {/* Clipped to the box, so a copy wider than the page cannot widen it. */}
      <div aria-hidden inert className="invisible absolute inset-0 overflow-hidden">
        <div ref={setProbe} className="w-max">
          {row}
        </div>
      </div>
      {fits ? row : collapsed}
    </div>
  )
}
