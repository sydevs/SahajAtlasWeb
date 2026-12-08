import { type ReactNode, type Ref, useId, useLayoutEffect, useState } from 'react'
import { ChevronDown, Funnel, FunnelX, PanelRightClose } from 'lucide-react'
import clsx from 'clsx'
import { useLocation } from 'react-router'

import { Button } from '@/components/atoms/Button'
import { switchSurface } from '@/components/atoms/Checkbox'
import { Dropdown } from '@/components/atoms/Dropdown'
import { HoverLabel } from '@/components/atoms/HoverLabel'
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
import { useFilterEditor } from '@/hooks/use-filter-editor'
import { useFilterLabels, useFiltersLabel } from '@/hooks/use-filter-labels'
import { useLocale } from '@/hooks/use-locale'
import { usePlaceName } from '@/hooks/use-place-name'
import {
  type EventFilters,
  hasActiveFilters,
  ignoringRegion,
  isDateRestricted,
  scopeOffers,
} from '@/lib/shape'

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
   * `inline` (default): smaller bordered buttons in a view's toolbar, such as the calendar's.
   * `floating`: buttons lifted off the map, across its top (`TopFilters`, `FullInterface`).
   */
  variant?: Variant
  /**
   * Inline only, the inline embed's toolbar row (`InlineColumns`): on one line where it fits its
   * box, and one Filters button opening every question in a modal where it would wrap. At the
   * start where the embed stacks (a phone), at the end beside a list.
   */
  fit?: boolean
  /** With `fit`: the one Filters button whatever fits, as where the inline embed is one column. */
  collapse?: boolean
}

const switchMark = switchSurface({ color: 'current', size: 'xs' })

/**
 * The switch at the end of the Online and place toggles, so each reads as on or off at a glance. A picture only:
 * the button is the toggle, and says so with `aria-pressed`.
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
 * The place the toggle offers: the results' own, pressed, or one just let go, unpressed, so it can
 * be pressed back. A place let go is forgotten once the visitor leaves these results or searches
 * another place, where it would narrow nothing they are looking at.
 */
function useOfferedPlace(
  answeredPlace: string | null,
  value: EventFilters,
  onChange: (next: EventFilters) => void,
) {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const results = [location.pathname, params.get('q'), params.get('center')].join('|')
  const [letGo, setLetGo] = useState<{ place: string; results: string } | null>(null)

  // While rendering, not in an effect, so no frame offers a place from other results.
  if (letGo && letGo.results !== results) setLetGo(null)

  return {
    place: answeredPlace ?? letGo?.place ?? null,
    pressed: answeredPlace !== null,
    toggle: () => {
      if (answeredPlace) setLetGo({ place: answeredPlace, results })
      onChange({ ...value, region: answeredPlace ? null : (letGo?.place ?? null) })
    },
  }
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
          className={clsx('max-w-56', buttonLook(variant, filled).className)}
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
  const {
    filters: value,
    write: onChange,
    clear: onClear,
    answeredPlace,
  } = useFilterEditor('buttons')
  const placeName = usePlaceName(answeredPlace)
  const [open, setOpen] = useState(false)
  const { count, label } = useFiltersLabel(answeredPlace ? value : ignoringRegion(value))

  return (
    <>
      <Button {...buttonLook('inline', count > 0)} radius="full" onClick={() => setOpen(true)}>
        <Funnel aria-hidden size={16} />
        <span className="literal-count">{label}</span>
      </Button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent closeLabel={t('common.chrome.close')} title={t('filters.chrome.title')}>
          {/* Mounted only while open, so the live counts are taken only while someone chooses. */}
          <FilterPanel
            answeredPlace={placeName}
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
  answeredPlace,
}: {
  answeredPlace: string | undefined
  value: EventFilters
  onChange: (next: EventFilters) => void
  onClear: () => void
  onDone?: () => void
  compact?: boolean
}) {
  const facets = useFilterCounts(value)

  return (
    <>
      <ModalBody className="pb-4">
        <SearchFilters
          answeredPlace={answeredPlace}
          compact={compact}
          facets={facets}
          value={value}
          onChange={onChange}
        />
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
 * Every filter question open at once over the inline map's right side, for a page that asks for
 * them there (`filters=panel`). Each tap applies at once, as the buttons' do, and the list beside
 * the map is what they narrow, so the foot only clears. With `onHide`, a quiet Hide in its corner folds it
 * away (`FilterSideButton` brings it back).
 */
export function FilterSidePanel({
  onHide,
  hideRef,
}: {
  onHide?: () => void
  hideRef?: Ref<HTMLButtonElement>
}) {
  const { t } = useLocale()
  const {
    filters: value,
    write: onChange,
    clear: onClear,
    answeredPlace,
  } = useFilterEditor('buttons')
  const placeName = usePlaceName(answeredPlace)
  const titleId = useId()
  const hideId = useId()

  return (
    <aside
      aria-labelledby={titleId}
      // `min-h-0`, so its questions scroll inside whatever caps its height.
      className="flex min-h-0 flex-col rounded-2xl border border-divider bg-background text-foreground shadow-lg"
    >
      <div
        className={clsx(
          'flex shrink-0 items-center justify-between gap-2 ps-4 pb-1',
          onHide ? 'pe-2 pt-2' : 'pe-4 pt-3',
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
      <FilterPanel
        compact
        answeredPlace={placeName}
        value={value}
        onChange={onChange}
        onClear={onClear}
      />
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
  const { filters, answeredPlace } = useFilterEditor('buttons')
  const { count, label } = useFiltersLabel(answeredPlace ? filters : ignoringRegion(filters))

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
 * The filters on a computer: Online, a toggle with a switch at its end that shows only online
 * classes, then When and Language, each a button whose menu asks the phone's own questions
 * (`shownGroups`) from the same blocks. Where is the place search's question, not theirs, so the
 * place shows only while the results are narrowed to it: a toggle leading the row, pressed, whose
 * press takes the place back and leaves it offered (`useOfferedPlace`). They read and write the URL (`useFilterEditor`), and every tap
 * applies at once. A button with an answer is filled and names it ("Tue · Evening").
 */
export function FilterMenus({
  variant = 'inline',
  fit = false,
  collapse = false,
}: FilterMenusProps) {
  const { t } = useLocale()
  const {
    filters: value,
    write: onChange,
    clear: onClear,
    answeredPlace,
  } = useFilterEditor('buttons')
  const offered = useOfferedPlace(answeredPlace, value, onChange)
  const placeName = usePlaceName(offered.place)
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

  // Clear's arrival must move nothing already there: a button whose menu is open must not slide
  // out from under the pointer. So it leads a row that ends on the right, and ends one that starts
  // on the left (a fitted row where the embed stacks). On the map the row is centred, so Clear
  // hangs off its start, outside it. Its funnel keeps it from reading as a close button.
  const clear = hasActiveFilters(ignoringRegion(value)) && (
    <span
      className={clsx(
        'flex',
        fit && '@max-sy-cols:order-last',
        variant === 'floating' && 'absolute end-full top-0 me-2',
      )}
    >
      <HoverLabel text={t('filters.chrome.clear')}>
        <Button
          isIconOnly
          {...buttonLook(variant, false)}
          aria-label={t('filters.chrome.clear')}
          radius="full"
          onClick={onClear}
        >
          <FunnelX aria-hidden size={variant === 'floating' ? 18 : 16} />
        </Button>
      </HoverLabel>
    </span>
  )

  const row = (
    <div
      aria-label={t('filters.chrome.title')}
      // On the map its caller places and sizes it (`CornerControls`). `font-sans` undoes the
      // map's own Helvetica.
      className={clsx(
        'flex items-center gap-2',
        fit ? 'flex-nowrap' : 'flex-wrap',
        variant === 'floating' ? 'relative justify-center font-sans' : 'justify-end',
      )}
      role="group"
    >
      {clear}
      {placeName && (
        <Button
          {...buttonLook(variant, offered.pressed)}
          aria-pressed={offered.pressed}
          className={clsx('max-w-56', buttonLook(variant, offered.pressed).className)}
          radius="full"
          onClick={offered.toggle}
        >
          <span className="min-w-0 truncate">
            <span className="sr-only">{t('filters.place.label')}: </span>
            {placeName}
          </span>
          <SwitchMark on={offered.pressed} />
        </Button>
      )}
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

  return fit ? (
    <FitOrCollapse collapse={collapse} collapsed={<FilterPanelButton />} row={row} />
  ) : (
    row
  )
}

/**
 * The row where it fits its box on one line, and the one Filters button where it would not, so
 * the toolbar never wraps. What fits is a question of the row's own width, which its answers
 * change ("Tue, Wed · Evening"), so no container breakpoint can ask it: a hidden copy of the row,
 * at its natural width, is measured against the box, and says when there is room again once the
 * button has taken the row's place. Measured in a layout effect, so no frame shows the wrong one.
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
    // its content, the one-line row would be the toolbar's narrowest width, and the page would
    // widen to hold it. Not `contain: layout`, which would re-parent the fixed layer. Over a map
    // strip as wide as the page, on a phone, it starts at its left edge, where the list below
    // starts; beside a list, it ends over the map's right.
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
