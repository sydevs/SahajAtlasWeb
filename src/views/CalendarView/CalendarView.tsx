import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { DateTime } from 'luxon'
import { List } from 'lucide-react'

import { MonthView } from './MonthView'
import { WeekList } from './WeekList'
import { DayHeadingTop } from './EntryList'
import { CALENDAR_HEADER, calendarControls } from './calendar-chrome'

import { Button } from '@/components/atoms/Button'
import { ChevronBack, ChevronForward } from '@/components/atoms/Icons'
import { DrawerBody, DrawerHeader, useDrawerMode } from '@/components/atoms/Drawer'
import { ToggleGroup } from '@/components/atoms/ToggleGroup'
import { ActiveFilterChips } from '@/components/molecules'
import { ResetErrorBoundary } from '@/components/organisms'
import api from '@/config/api'
import { regionRoute } from '@/config/api/fetch'
import { useIsWideWidget } from '@/config/responsive'
import { useCalendarPosition } from '@/config/store'
import { useElementHeight } from '@/hooks/use-measured'
import { useEventFilters } from '@/hooks/use-filters'
import { InlineTools } from '@/hooks/use-inline-aside'
import { useLocale } from '@/hooks/use-locale'
import { useServedLocale } from '@/hooks/use-served-locale'
import { useRegions } from '@/hooks/use-regions'
import {
  type CalendarViewName,
  type CalendarWindow,
  type EventFilters,
  DEFAULT_FILTERS,
  calendarViewPath,
  isFullWidthCalendarView,
  WEEK_PARAM,
  calendarWindow,
  cameFrom,
  entryDay,
  eventsToCalendarEntries,
  filtersKey,
  filtersToParams,
  hasActiveFilters,
  shiftWeek,
  slugPlaceName,
  todayISO,
  weekFrom,
  withQuery,
} from '@/lib/shape'
import { formatDateRange, formatMonth, zoneCity } from '@/lib/time'
import { BackButton } from '@/views/nav'
import {
  CloseMapButton,
  DrawerTitle,
  ExpandSheetButton,
  FilterButton,
  useDrawerControl,
} from '@/views/shared'
import { DrawerErrorBody, DrawerLoadingBody } from '@/views/fallbacks'
import { FilterMenus } from '@/components/organisms/FilterMenus'
import { LanguageMenu } from '@/components/organisms/LanguageMenu'

// The date the Month has in view, or today until the visitor moves it.
const useFocusedDate = () => useCalendarPosition((s) => s.date) ?? todayISO()

const setFocused = (day: string) => useCalendarPosition.getState().setDate(day)

/** Switches the view in place, the Week opening on `week`, or on today without one. */
function useSetCalendarView() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()

  return (view: CalendarViewName, week: string | null = null) => {
    const next = new URLSearchParams(params)

    // Which week is still a parameter — the segment names the view, not the date. The Month
    // carries no week, so leaving one would reopen the Week on a stale day.
    if (view === 'week' && week) next.set(WEEK_PARAM, week)
    else next.delete(WEEK_PARAM)

    const query = next.toString()

    navigate(`${calendarViewPath(view)}${query ? `?${query}` : ''}`, {
      // `state` carries the entry's depth, which a replace without it would strip.
      replace: true,
      state: location.state,
    })
  }
}

// The place the calendar is scoped to: its name from the one naming rule, the route to its own
// list, which is a different question from what it is called, and its id, which the entries'
// places leave out with the regions above it. The node answers all three, so this
// calls the rule rather than `usePlaceName`, which would read the same tree a second time.
function usePlace(slug: string | null) {
  const { countryName } = useLocale()
  const { data: regions } = useRegions()
  const node = slug ? regions?.find((region) => region.slug === slug) : undefined

  return {
    name: slug ? slugPlaceName(slug, node, countryName) : undefined,
    path: node ? regionRoute(node) : '/',
    id: node?.id,
  }
}

function CalendarHeader({
  view,
  week,
  fullWidth,
  controlsRef,
}: {
  view: CalendarViewName
  week: CalendarWindow
  fullWidth: boolean
  /** The switch and dates' row, whose band the day headings stick under inline. */
  controlsRef: (node: HTMLDivElement | null) => void
}) {
  const { t } = useTranslation()
  const { formatLocale } = useLocale()
  const setView = useSetCalendarView()
  const filters = useEventFilters()
  const { dismiss } = useDrawerControl()
  const navigate = useNavigate()
  const location = useLocation()
  const focused = useFocusedDate()
  const place = usePlace(filters.region)
  const dateInputRef = useRef<HTMLInputElement>(null)
  const today = todayISO()
  const isWeek = view === 'week'
  const month = DateTime.fromISO(focused).startOf('month')
  // The Month's label is the SHORT month name: at 390px "December 2026" wrapped the one row of
  // `calendarControls` where "November 2026" cleared by 0.4px, and the short name clears all twelve.
  // shortcut: a box narrower than 390px wraps the row again (#574) — pass the width signal into
  // the chrome (`SkeletonCalendarControls`) once one is needed there.
  const label = !isWeek
    ? formatMonth(month, formatLocale, fullWidth ? 'long' : 'short')
    : week.isThisWeek
      ? t('calendar.next_7_days')
      : formatDateRange(DateTime.fromISO(week.start), DateTime.fromISO(week.end), formatLocale)
  // Nothing before today has classes, so neither view pages back past it.
  const atStart = isWeek ? week.isThisWeek : month <= DateTime.now().startOf('month')

  const pick = (day: string) => (isWeek ? setView('week', weekFrom(day, today)) : setFocused(day))

  // The list it was opened from — the place's own, the search results or the online classes —
  // which it steps back to, so flipping between the two never piles up entries behind Back. Opened
  // from anywhere else, the place's own list, narrowed by the same answers.
  const lists = [place.path, '/search', `${place.path === '/' ? '' : place.path}/online`]
  const goToList = () =>
    lists.some((route) => cameFrom(location, route))
      ? dismiss()
      : navigate(withQuery(place.path, filtersToParams({ ...filters, region: null })), {
          replace: true,
          state: location.state,
        })

  const step = (direction: -1 | 1) => {
    if (isWeek) return setView('week', shiftWeek(week, direction, today))

    const next = month.plus({ months: direction })

    // This month opens on today, so the phone list starts on a day still to come.
    setFocused((next.hasSame(DateTime.now(), 'month') ? today : next.toISODate()) ?? today)
  }

  const switchTo = (next: string) => {
    if (next !== 'month' && next !== 'week') return
    // The Month opens on the Week's first day.
    if (next === 'month' && isWeek) setFocused(week.start)
    setView(next)
  }

  return (
    <>
      {/* Inline beside a map this row empties: Back goes above the page heading and the filter
          buttons above the map, so it takes no room then. */}
      <div className="flex w-full items-center justify-between gap-2 [&:not(:has(button,a))]:hidden">
        <BackButton />
        {/* Full width, the calendar covers the map, so its header carries the map's controls too. */}
        {fullWidth ? (
          <div className="flex items-start gap-2">
            <FilterMenus />
            <LanguageMenu />
            <CloseMapButton variant="inline" />
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <FilterButton iconOnly />
          </div>
        )}
      </div>
      {/* Inline, the way back to the list also leads the toolbar above the map, where a list's
          Calendar sits. */}
      <InlineTools>
        <Button
          className="shrink-0"
          color="primary"
          icon={List}
          size="sm"
          variant="flat"
          onClick={goToList}
        >
          {t('calendar.view_list')}
        </Button>
      </InlineTools>
      {/* Pulled down to the peek, the way to raise the sheet again, as every other header has. */}
      <ExpandSheetButton />
      {/* Inline, the page heading names the calendar's place, so this gives way to it. */}
      <DrawerTitle place title={place.name ?? t('calendar.title')} />

      {/* Marks the band that sticks inline with the switch and the dates (`sticky-search`). */}
      <div ref={controlsRef} data-sy-sticky className={calendarControls({ week: isWeek })}>
        <ToggleGroup
          joined
          aria-label={t('calendar.title')}
          options={[
            { value: 'month', label: t('calendar.view_month') },
            { value: 'week', label: t('calendar.view_week') },
          ]}
          type="single"
          value={view}
          onChange={switchTo}
        />

        <div className="flex items-center gap-0.5">
          <Button
            iconOnly
            className="icon:text-[16px]"
            disabled={atStart}
            icon={ChevronBack}
            size="sm"
            variant="ghost"
            onClick={() => step(-1)}
          >
            {t('calendar.previous')}
          </Button>

          {/* The label opens the browser's own date picker, which has its own Today. The input
              overlays the label so the picker anchors to it, and stays click-through. Its
              `field-size` keeps Safari from zooming should it ever take focus (#322). */}
          <div className="relative">
            <button
              // A drawn 44px on a touch screen, like the arrows either side (#432).
              className="inline-flex items-center rounded-lg px-1.5 py-1 text-sm font-medium hover:bg-primary-3 pointer-coarse:min-h-11 pointer-coarse:px-3"
              type="button"
              onClick={() => dateInputRef.current?.showPicker?.()}
            >
              {label}
            </button>
            <input
              ref={dateInputRef}
              aria-label={t('calendar.a11y.pick_date')}
              className="pointer-events-none absolute inset-0 h-full w-full field-size opacity-0"
              min={today}
              tabIndex={-1}
              type="date"
              value={isWeek ? week.start : focused}
              onChange={(event) => event.target.value && pick(event.target.value)}
            />
          </div>

          <Button
            iconOnly
            className="icon:text-[16px]"
            icon={ChevronForward}
            size="sm"
            variant="ghost"
            onClick={() => step(1)}
          >
            {t('calendar.next')}
          </Button>
        </div>
      </div>
    </>
  )
}

/**
 * The calendar, at `/calendar`, optionally scoped with `?region=<slug>`: a Month, or the Week
 * (`/calendar/week`) of a place's next seven days. The entries are the filtered feed
 * (`getCalendarEvents`) expanded into one per upcoming occurrence, each at its own wall clock.
 * This view is placeless, so it never frames the map. The Filter button opens FilterView as an
 * overlay over this still-mounted view (DrawerStack).
 *
 * A place page's Calendar button opens it; Back, and inline the toolbar's List, lead back.
 */
export function CalendarView({
  view,
}: {
  /** The last segment of the route: `month` at `/calendar`, `week` at `/calendar/week`. */
  view: CalendarViewName
}) {
  const filters = useEventFilters()
  const [params] = useSearchParams()
  const week = calendarWindow(params, todayISO())
  // Inline, the toolbar above the map carries the filter buttons, so the header never does.
  const inline = useDrawerMode() === 'inline'
  const isWide = useIsWideWidget()
  const fullWidth = !inline && isFullWidthCalendarView(isWide, view)
  // Inline the controls' band sticks under the host's header (`sticky-search`), so the day
  // headings stick under the band (`DayHeadingTop`): its own top (`--sy-stick-top`), plus its
  // height.
  const [band, setBand] = useState<HTMLElement | null>(null)
  const adoptControls = useCallback(
    (node: HTMLDivElement | null) => setBand(node?.closest<HTMLElement>('[data-band]') ?? null),
    [],
  )
  const bandHeight = useElementHeight(band)
  const dayTop = inline ? `calc(var(--sy-stick-top, 16px) + ${bandHeight}px)` : undefined
  // What the list shows: a new one, picked with the controls stuck over a list scrolled away
  // under them, starts from its own top rather than somewhere in its middle.
  const month = useFocusedDate().slice(0, 7)
  const shown = filtersKey(filters)
  const listing = `${view}|${week.start}|${month}|${shown}`

  useScrollToTopOnChange(inline ? band : null, listing)

  return (
    <>
      <DrawerHeader className={CALENDAR_HEADER}>
        <CalendarHeader controlsRef={adoptControls} fullWidth={fullWidth} view={view} week={week} />
      </DrawerHeader>
      {/* Full width, the filter buttons in the header name every answer. */}
      {!fullWidth && <ActiveFilterChips />}
      {/* The body owns the `['calendar', …]` read, so a failed read keeps the working header
          above it rather than escalating to the drawer boundary (#89). `resetKeys` moves it on
          when the filters do (`listResetKey`, lib/shape/path.ts). */}
      <DayHeadingTop value={dayTop}>
        <ResetErrorBoundary FallbackComponent={DrawerErrorBody} resetKeys={[shown]}>
          {/* Below the header, so the body's placeholder alone: the drawer's own fallback draws
              the same month, so the two hand over without a change. */}
          <Suspense fallback={<DrawerLoadingBody body={view} />}>
            <CalendarBody filters={filters} view={view} week={week} />
          </Suspense>
        </ResetErrorBoundary>
      </DayHeadingTop>
    </>
  )
}

function CalendarBody({
  filters,
  view,
  week,
}: {
  filters: EventFilters
  view: CalendarViewName
  week: CalendarWindow
}) {
  const { t } = useTranslation()
  const { formatLocale, formatRegion, countryName } = useLocale()
  const locale = useServedLocale()
  const listedUnder = usePlace(filters.region).id
  const isWide = useIsWideWidget()
  const focused = useFocusedDate()
  const setView = useSetCalendarView()
  const today = todayISO()
  // A busy Month day's "+ N classes", or an empty week's next class, opens the Week from it.
  const openWeek = (day: string) => setView('week', weekFrom(day, today))
  // One read for every date, so paging the Week or the Month never refetches.
  const anyDate = { ...filters, dateRange: DEFAULT_FILTERS.dateRange }
  const anyDateKey = filtersKey(anyDate)
  const { data: source } = useSuspenseQuery({
    queryKey: ['calendar', anyDateKey, locale],
    queryFn: () => api.getCalendarEvents(anyDate, locale),
  })

  // Keyed on the filters' string form, so a page of the Week does not expand the whole feed again.
  const shownKey = filtersKey(filters)
  const entries = useMemo(
    () => eventsToCalendarEntries(source, filters, { countryName, listedUnder }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shownKey` stands in for the filters it is built from.
    [source, shownKey, countryName, listedUnder],
  )
  // The days on screen: the Week's seven, or the Month's month.
  const onScreen = (day: string) =>
    view === 'week' ? day >= week.start && day <= week.end : day.startsWith(focused.slice(0, 7))

  // Says whose clock the times are in: an in-person class reads in its own zone and an online
  // one in the viewer's, so a London visitor's 1:00 AM Toronto class looks like a mistake
  // without it (#25). Only while an online class is on screen.
  const hasOnline = entries.some((entry) => entry.online && onScreen(entryDay(entry)))

  return (
    <>
      {hasOnline && (
        <p className="shrink-0 px-gutter py-3 text-xs text-gray-11">
          {t('calendar.times_note', { zone: zoneCity(DateTime.local().zoneName) })}
        </p>
      )}
      {/* The Week's day bands stick to the body's own top edge, so it takes no top padding. */}
      <DrawerBody className={`max-w-none pb-4 ${view === 'week' ? '' : 'px-gutter pt-4'}`}>
        {view === 'week' ? (
          <WeekList
            entries={entries}
            filtered={hasActiveFilters(filters)}
            locale={formatLocale}
            week={week}
            onWeekFrom={openWeek}
          />
        ) : (
          <MonthView
            entries={entries}
            focused={focused}
            locale={formatLocale}
            region={formatRegion}
            wide={isWide}
            onFocus={setFocused}
            onWeekFrom={openWeek}
          />
        )}
      </DrawerBody>
    </>
  )
}

/**
 * Brings a stuck band's column back to its top when `key` changes. Only while the band is stuck:
 * a visitor who has not scrolled past it is already at the top. The column carries the scroll
 * margin that leaves it under the host's header (`sticky-search`), so whichever box scrolls the
 * page, the host's or a framed one, lands it the same way.
 */
function useScrollToTopOnChange(band: HTMLElement | null, key: string) {
  const last = useRef(key)

  useEffect(() => {
    if (key === last.current) return
    last.current = key
    if (!band) return

    const column = band.closest<HTMLElement>('.sticky-search > *')
    const stickTop = parseFloat(getComputedStyle(band).top)

    if (column && column.getBoundingClientRect().top < stickTop) {
      column.scrollIntoView({ block: 'start' })
    }
  }, [band, key])
}
