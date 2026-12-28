import { type ReactNode, useLayoutEffect, useState } from 'react'
import { ChevronDown, Funnel, FunnelX } from 'lucide-react'
import clsx from 'clsx'

import { Button } from '@/components/atoms/Button'
import { switchSurface } from '@/components/atoms/Switch'
import { Popover } from '@/components/atoms/Popover'
import { Modal, ModalBody, ModalContent, ModalFooter } from '@/components/atoms/Modal'
import {
  DayFilter,
  FilterFoot,
  LanguageFilter,
  MoreFilters,
  SearchFilters,
  TimeFilter,
} from '@/components/organisms/SearchFilters'
import { useFilterCounts, useFilterScope } from '@/hooks/use-filter-counts'
import { useEventFilters, useSetFilters } from '@/hooks/use-filters'
import { useFilterLabels, useFiltersLabel } from '@/hooks/use-filter-labels'
import { useLocale } from '@/hooks/use-locale'
import { type EventFilters, hasActiveFilters, isDateRestricted, scopeOffers } from '@/lib/shape'

/** The parts of an answer that are set, as one line: "Tue, Wed · Evening". */
const summarize = (parts: (string | null | undefined)[]): string =>
  parts.filter(Boolean).join(' · ')

type Menu = 'when' | 'language'

type Variant = 'inline' | 'floating'

// Floating over the map, a button is lifted off it; inline in a toolbar it sits with the toolbar's
// own controls, smaller and unlifted, its border a step darker while unfilled. Filled, it takes
// the primary fill either way.
const buttonLook = (variant: Variant, filled: boolean) =>
  variant === 'floating'
    ? ({ variant: 'floating', size: 'md', color: filled ? 'primary' : 'neutral' } as const)
    : ({
        variant: filled ? 'solid' : 'bordered',
        size: 'sm',
        color: filled ? 'primary' : 'neutral',
        className: filled ? undefined : 'border-gray-6',
      } as const)

// How many answers a button names before it counts them instead.
const MAX_NAMED = 2

export type FilterMenusProps = {
  /**
   * What the row does where it runs out of room: `stack` wraps onto more lines, `fit` gives way to
   * one Filters button, and `collapse` is always that one button.
   */
  layout?: 'stack' | 'fit' | 'collapse'
  /** Whether the buttons sit in a toolbar or float over the map. */
  variant?: Variant
}

const switchMark = switchSurface({ color: 'current', size: 'xs' })

/**
 * The switch at the end of the Online toggle, so it reads as on or off at a glance. A
 * picture only: the button is the toggle, and says so with `aria-pressed`.
 */
function SwitchMark({ on }: { on: boolean }) {
  const state = on ? 'checked' : 'unchecked'

  return (
    // `flex`: Radix's own root is a `<button>`, which centres the thumb by itself.
    <span
      aria-hidden
      className={switchMark.root({ className: '-me-1 flex items-center' })}
      data-state={state}
    >
      <span className={switchMark.thumb()} data-state={state} />
    </span>
  )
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
    <Popover
      fitHeight
      align="end"
      aria-label={label}
      trigger={(props) => (
        <Button
          {...props}
          {...buttonLook(variant, filled)}
          className={clsx('max-w-56', buttonLook(variant, filled).className)}
          radius="full"
        >
          {/* `literal-count`: Button turns the "(7)" ligature off for a plain string only. */}
          <span className="min-w-0 truncate literal-count">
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
    </Popover>
  )
}

/**
 * The Filters button a toolbar shows where the row would not fit, and the modal it opens: the
 * filter drawer's questions and footer, writing the URL on every tap as the row does. Closing
 * leaves the visitor on the list the answers already narrowed.
 */
function FilterPanelButton() {
  const { t } = useLocale()
  const filters = useEventFilters()
  const [open, setOpen] = useState(false)
  const { count, label } = useFiltersLabel(filters)

  return (
    <>
      <Button
        {...buttonLook('inline', count > 0)}
        className={clsx(buttonLook('inline', count > 0).className, 'icon:text-[16px]')}
        icon={Funnel}
        radius="full"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent title={t('filters.chrome.title')}>
          {/* Mounted only while open, so the live counts are taken only while someone chooses. */}
          <FilterPanel onDone={() => setOpen(false)} />
        </ModalContent>
      </Modal>
    </>
  )
}

/**
 * Every question at once, over a foot that clears them, names the answer to remove, or closes onto
 * the classes (`onDone`).
 */
function FilterPanel({ onDone }: { onDone: () => void }) {
  const value = useEventFilters()
  const { setFilters: onChange, clearFilters: onClear } = useSetFilters()
  const facets = useFilterCounts(value)

  return (
    <>
      {/* Room for the first question's Clear, whose tap area the scrolling body would clip. */}
      <ModalBody className="pb-4 pointer-coarse:pt-4">
        <SearchFilters facets={facets} value={value} onChange={onChange} />
      </ModalBody>
      <FilterFoot
        facets={facets}
        footer={(rows) => <ModalFooter className="flex-wrap items-center">{rows}</ModalFooter>}
        value={value}
        onChange={onChange}
        onClear={onClear}
        onDone={onDone}
      />
    </>
  )
}

/**
 * The filters on a computer: Online, a toggle with a switch at its end that shows only online
 * classes, then When and Class language, each a button whose menu asks the phone's own questions
 * (`shownGroups`) from the same blocks. Where is the place search's question, not theirs: the page
 * is the place. They read and write the URL (`useEventFilters`, `useSetFilters`), and every tap
 * applies at once. A button with an answer is filled and names it ("Tue · Evening"). `inline` is
 * the smaller toolbar row (the calendar's); `floating` lifts the buttons off the map. `fit` and
 * `collapse` are the inline embed's row, beside its list and stacked over it.
 */
export function FilterMenus({ variant = 'inline', layout = 'stack' }: FilterMenusProps) {
  const { t } = useLocale()
  const value = useEventFilters()
  const { setFilters: onChange, clearFilters: onClear } = useSetFilters()
  const scope = useFilterScope(value)
  const labels = useFilterLabels(value)
  const menu = { value, onChange }
  const stacked = layout === 'stack'

  const whenCount =
    value.daysOfWeek.length +
    value.timeOfDay.length +
    Number(value.cadence !== 'any') +
    Number(isDateRestricted(value.dateRange))
  // Past two answers a button names how many, not which: a list would not fit it.
  const whenSummary =
    whenCount > MAX_NAMED
      ? t('filters.when.count', { number: whenCount })
      : summarize([labels.days, labels.time, labels.cadence, labels.dates])
  const offers = scopeOffers(value, scope ?? [])
  // In person is not offered here, though a link or the phone's Filters can ask for it: then
  // Online stays unpressed, and Clear undoes it.
  const online = value.format === 'online'

  // Clear's arrival must move nothing already there: a button whose menu is open must not slide
  // out from under the pointer. So it leads a row that ends on the right, and ends one that starts
  // on the left (a fitted row where the embed stacks). On the map the row is centred, so Clear
  // hangs off its start, outside it. Its funnel keeps it from reading as a close button.
  const clear = hasActiveFilters(value) && (
    <span
      className={clsx(
        'flex',
        !stacked && '@max-sy-cols:order-last',
        variant === 'floating' && 'absolute end-full top-0 me-2',
      )}
    >
      <Button
        {...buttonLook(variant, false)}
        iconOnly
        className={clsx(
          buttonLook(variant, false).className,
          variant === 'floating' ? 'icon:text-[18px]' : 'icon:text-[16px]',
        )}
        icon={FunnelX}
        radius="full"
        onClick={onClear}
      >
        {t('filters.chrome.clear')}
      </Button>
    </span>
  )

  const row = (
    <div
      aria-label={t('filters.chrome.title')}
      // On the map its caller places and sizes it (`CornerControls`). `font-sans` undoes the
      // map's own Helvetica.
      className={clsx(
        'flex items-center gap-2',
        stacked ? 'flex-wrap' : 'flex-nowrap',
        variant === 'floating' ? 'relative justify-center font-sans' : 'justify-end',
      )}
      role="group"
    >
      {clear}
      {offers.format && (
        <Button
          {...buttonLook(variant, online)}
          aria-pressed={online}
          radius="full"
          onClick={() => onChange({ ...value, format: online ? 'any' : 'online' })}
        >
          {t('common.format.online')}
          <SwitchMark on={online} />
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
              ? t('filters.language.count', { number: value.languages.length })
              : labels.languages
          }
          variant={variant}
        >
          <MenuBody {...menu} menu="language" />
        </FilterMenu>
      )}
    </div>
  )

  return stacked ? (
    row
  ) : (
    <FitOrCollapse collapse={layout === 'collapse'} collapsed={<FilterPanelButton />} row={row} />
  )
}

/**
 * The row where it fits its box on one line, and the one Filters button where it would not, so the
 * toolbar never wraps. What fits is the row's own width, which its answers change ("Tue, Wed ·
 * Evening"), so no container breakpoint can ask it: a hidden copy at its natural width is measured
 * against the box, in a layout effect, so no frame shows the wrong one.
 */
function FitOrCollapse({
  row,
  collapsed,
  collapse,
}: {
  row: ReactNode
  collapsed: ReactNode
  collapse: boolean
}) {
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [probe, setProbe] = useState<HTMLDivElement | null>(null)
  const [fits, setFits] = useState(true)

  useLayoutEffect(() => {
    if (collapse || !box || !probe) return
    const read = () => setFits(probe.offsetWidth <= box.clientWidth)

    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)

    observer.observe(box)
    observer.observe(probe)

    return () => observer.disconnect()
  }, [collapse, box, probe])

  return (
    // ⚠ Inline-size containment, so the box's width is only what its parent leaves it: sized by
    // its content, the one-line row would be the toolbar's narrowest width and the page would widen
    // to hold it. Not `contain: layout`, which would re-parent the fixed layer. It starts at the
    // left edge over a full-width map strip, where the list below starts; beside a list, at right.
    <div
      ref={setBox}
      className="relative flex min-w-0 flex-1 justify-start [contain:inline-size] @min-sy-cols:justify-end"
    >
      {/* Clipped to the box, so a copy wider than the page cannot widen it. Left unmounted while
          collapsed: the button holds the row's place whatever the probe would answer, and under
          the phone crossing that is every render. */}
      {!collapse && (
        <div aria-hidden inert className="invisible absolute inset-0 overflow-hidden">
          <div ref={setProbe} className="w-max">
            {row}
          </div>
        </div>
      )}
      {fits && !collapse ? row : collapsed}
    </div>
  )
}
