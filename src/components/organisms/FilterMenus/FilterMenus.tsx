import { type ReactNode, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronDown, Funnel, X } from 'lucide-react'
import clsx from 'clsx'

import { Button } from '@/components/atoms/Button'
import { Dropdown } from '@/components/atoms/Dropdown'
import { HoverLabel } from '@/components/atoms/HoverLabel'
import { Modal, ModalBody, ModalContent, ModalFooter } from '@/components/atoms/Modal'
import {
  DayFilter,
  FormatFilter,
  LanguageFilter,
  MoreFilters,
  SearchFilters,
  TimeFilter,
} from '@/components/organisms/SearchFilters'
import { WhereFilter, type WhereFilterProps } from '@/components/organisms/WhereFilter'
import { useSearchFocus } from '@/config/store'
import { useFilterCounts, useFilterScope } from '@/hooks/use-filter-counts'
import { useFilterEditor } from '@/hooks/use-filter-editor'
import { useFilterLabels } from '@/hooks/use-filter-labels'
import { useFilterRecovery } from '@/hooks/use-filter-recovery'
import { useEventFilters } from '@/hooks/use-filters'
import { useLocale } from '@/hooks/use-locale'
import { useNearVisitor } from '@/hooks/use-near-me'
import { usePlaceName } from '@/hooks/use-place-name'
import {
  type EventFilters,
  activeFilterCount,
  hasActiveFilters,
  isDateRestricted,
  parseCenter,
  scopeOffers,
  searchedPlaceName,
} from '@/lib/shape'

/** The parts of an answer that are set, as one line: "Tue, Wed · Evening". */
const summarize = (parts: (string | null | undefined)[]): string =>
  parts.filter(Boolean).join(' · ')

type Menu = 'where' | 'when' | 'language'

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
   * `floating`: buttons lifted off the map, in find-me's place in Mapbox's control corner.
   */
  variant?: Variant
  /**
   * Inline only: in a box narrower than `@lg`, one Filters button in place of the row, opening
   * every question at once in a modal. A phone's row wraps into a block taller than the map strip
   * under it.
   */
  collapse?: boolean
}

// Focuses the list's search box beside the buttons, and leaves no request behind where none is
// on screen to take it.
const focusSearch = () => {
  const { request, consume } = useSearchFocus.getState()

  request()
  consume()
}

/**
 * One button's menu. It mounts only while open, so the live counts are taken only while someone is
 * choosing; the closed buttons need none.
 */
function MenuBody({
  menu,
  value,
  onChange,
  where,
}: {
  menu: Menu
  value: EventFilters
  onChange: (next: EventFilters) => void
  where: Omit<WhereFilterProps, 'counts' | 'onSearchInstead'>
}) {
  const facets = useFilterCounts(value)
  const block = {
    value,
    facets,
    patch: (next: Partial<EventFilters>) => onChange({ ...value, ...next }),
  }

  return (
    <>
      {menu === 'where' && (
        <>
          <WhereFilter {...where} counts={facets?.counts.format} onSearchInstead={focusSearch} />
          <FormatFilter {...block} />
        </>
      )}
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
 * The Filters button a narrow toolbar shows instead of the row, and the modal it opens: the
 * filter drawer's questions and footer, writing the URL on every tap as the row does. Closing
 * leaves the visitor on the list the answers already narrowed.
 */
function FilterPanelButton({
  value,
  onChange,
  onClear,
  where,
  className,
}: {
  value: EventFilters
  onChange: (next: EventFilters) => void
  onClear: () => void
  where: Omit<WhereFilterProps, 'counts' | 'onSearchInstead'>
  className?: string
}) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  // "Search instead" sends focus to the list's search box, which the modal's own focus restore
  // would otherwise take straight back to this button.
  const searching = useRef(false)
  const count = activeFilterCount(useEventFilters())
  const label = count > 0 ? `${t('filters.chrome.title')} (${count})` : t('filters.chrome.title')

  return (
    <>
      <Button
        {...buttonLook('inline', count > 0)}
        className={clsx(className, count === 0 && 'border-gray-6')}
        radius="full"
        onClick={() => setOpen(true)}
      >
        <Funnel aria-hidden size={16} />
        <span className="literal-count">{label}</span>
      </Button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent
          closeLabel={t('common.chrome.close')}
          title={t('filters.chrome.title')}
          onCloseAutoFocus={(event) => {
            if (!searching.current) return
            searching.current = false
            event.preventDefault()
            focusSearch()
          }}
        >
          {/* Mounted only while open, so the live counts are taken only while someone chooses. */}
          <FilterPanel
            value={value}
            where={{
              ...where,
              onSearchInstead: () => {
                searching.current = true
                setOpen(false)
              },
            }}
            onChange={onChange}
            onClear={onClear}
            onDone={() => setOpen(false)}
          />
        </ModalContent>
      </Modal>
    </>
  )
}

function FilterPanel({
  value,
  onChange,
  onClear,
  onDone,
  where,
}: {
  value: EventFilters
  onChange: (next: EventFilters) => void
  onClear: () => void
  onDone: () => void
  where: Omit<WhereFilterProps, 'counts'>
}) {
  const { t } = useLocale()
  const facets = useFilterCounts(value)
  const count = facets?.counts.total
  const answered = hasActiveFilters({ ...value, region: null })
  const removal = useFilterRecovery(value, count === 0 ? facets?.recovery : undefined, onChange)
  // Nothing matches, and removing any one answer still finds nothing: Clear is the way out.
  const clearLeads = count === 0 && !removal

  return (
    <>
      <ModalBody className="pb-4">
        <SearchFilters
          facets={facets}
          value={value}
          where={<WhereFilter {...where} counts={facets?.counts.format} />}
          onChange={onChange}
        />
      </ModalBody>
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
        {removal ? (
          <Button className="min-w-0 flex-1" color="primary" onClick={removal.apply}>
            <span className="truncate">{removal.label}</span>
          </Button>
        ) : (
          !clearLeads && (
            <Button
              className="flex-1"
              color={answered ? 'primary' : 'neutral'}
              variant={answered ? 'solid' : 'flat'}
              onClick={onDone}
            >
              {answered && count !== undefined
                ? t('filters.chrome.show_classes', { count })
                : t('common.chrome.close')}
            </Button>
          )
        )}
      </ModalFooter>
    </>
  )
}

/**
 * The filters on a computer: Where, When and Language, each a button whose menu asks the phone's
 * own questions (`shownGroups`) from the same blocks. They read and write the URL
 * (`useFilterEditor`), and every tap applies at once. A button with an answer is filled and names
 * it ("Tue · Evening"); Where names the place in scope, as an answer where a place was searched.
 */
export function FilterMenus({ variant = 'inline', collapse = false }: FilterMenusProps) {
  const { t } = useLocale()
  const { filters: value, write: onChange, clear: onClear, where } = useFilterEditor('buttons')
  const [searchParams] = useSearchParams()
  const center = parseCenter(searchParams.get('center'))
  const nearMe = useNearVisitor(center)
  const scope = useFilterScope(value)
  const labels = useFilterLabels(value)
  const regionName = usePlaceName(value.region)
  const menu = { value, onChange, where }

  // A searched place or Near me is an answer; a place page names its place without being one.
  const place = center
    ? nearMe
      ? t('filters.where.near_me')
      : searchedPlaceName(searchParams.get('q'))
    : regionName
  const whereSummary = summarize([place, labels.format])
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

  // Clear leads a row that ends on the right, in either variant, so its arrival moves nothing
  // already there (a button whose menu is open must not slide out from under the pointer), and in
  // a toolbar it is not read as the view's own close button in the corner.
  const clear = hasActiveFilters({ ...value, region: null }) && (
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
  )

  const row = (
    <div
      aria-label={t('filters.chrome.title')}
      // On the map the row is part of Mapbox's control corner (`MapControls`), which places it.
      // ⚠ Its widest is the map (`100cqw`, the map is the size container) less the side panel
      // (`DRAWER_W_PX`, its 16px inset and a 16px gap) and the control corner's own 16px margin,
      // so it wraps rather than running under the panel. `font-sans` undoes the map's own Helvetica.
      className={clsx(
        'flex flex-wrap items-center justify-end gap-2',
        variant === 'floating' && 'max-w-[calc(100cqw-var(--sy-drawer-w,384px)-48px)] font-sans',
      )}
      role="group"
    >
      {clear}
      {(where.searchable || offers.format || value.region) && (
        <FilterMenu
          filled={Boolean(center) || value.format !== 'any'}
          label={t('filters.where.label')}
          summary={whereSummary}
          variant={variant}
        >
          <MenuBody {...menu} menu="where" />
        </FilterMenu>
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

  if (variant !== 'inline' || !collapse) return row

  // Both drawn, and the box's width picks one in CSS (#107): no measuring, and no first frame
  // of the wrong one.
  return (
    <>
      <div className="hidden @lg:contents">{row}</div>
      <FilterPanelButton
        className="@lg:hidden"
        value={value}
        where={where}
        onChange={onChange}
        onClear={onClear}
      />
    </>
  )
}
