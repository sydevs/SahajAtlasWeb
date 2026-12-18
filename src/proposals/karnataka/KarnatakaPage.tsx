import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, Expand, Funnel, X } from 'lucide-react'
import { DateTime } from 'luxon'
import clsx from 'clsx'

import { COPY, type Copy, DEFAULT_INTRO } from './copy'
import { CENTRES, CITIES, type Centre, type City, type Language, cityById } from './data'
import { FilterSheet } from './FilterSheet'
import { KarnatakaMap, type MapFocus } from './KarnatakaMap'
import { SearchBox } from './SearchBox'
import { searchKarnataka } from './search'

import { Button } from '@/components/atoms/Button'
import { Disclosure } from '@/components/atoms/Disclosure'
import { NeedsToken } from '@/components/ladle'
import { List } from '@/components/molecules/List'
import { ListItem } from '@/components/molecules/ListItem'
import { useMeasured } from '@/hooks/use-measured'
import {
  DEFAULT_FILTERS,
  type EventFilters,
  activeFilterCount,
  facetCounts,
  matchesFilters,
  scopeFacets,
  todayISO,
} from '@/lib/shape'

type Pick =
  { kind: 'all' } | { kind: 'city'; cityId: string } | { kind: 'centre'; centreId: string }

const ALL: MapFocus = { kind: 'all' }
const EVENTS = CENTRES.map((centre) => centre.event)
const LOCALES: Record<Language, string> = { en: 'en-IN', kn: 'kn-IN' }
// `--container-sy-cols`: where the widget sets its list and its map side by side.
const TWO_COLUMNS_PX = 728
const twoColumns = (element: HTMLElement) => element.clientWidth >= TWO_COLUMNS_PX
const hasToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

const classLine = (centre: Centre, language: Language, copy: Copy) => {
  const [hour, minute] = centre.time.split(':').map(Number)
  const start = DateTime.fromObject({ weekday: centre.weekday, hour, minute }).setLocale(
    LOCALES[language],
  )

  return copy.weekly(start.toFormat('cccc'), start.toLocaleString(DateTime.TIME_SIMPLE))
}

const languageNames = (centre: Centre, language: Language) => {
  const names = new Intl.DisplayNames([LOCALES[language]], { type: 'language' })

  return centre.languages.map((code) => names.of(code) ?? code).join(', ')
}

export type KarnatakaPageProps = {
  language?: Language
  /**
   * The line above the search, which a page sets in its embed (the proposal's "intro" setting).
   * Empty hides it; absent, the default line shows.
   */
  intro?: string
  initialQuery?: string
  initialFiltersOpen?: boolean
  initialCityId?: string
  /** Absent, the city list starts open beside a wide map and folded on a phone. */
  initialCitiesOpen?: boolean
}

/**
 * The Karnataka page as the feedback asks for it, top to bottom: an instruction, the one search
 * box, Calendar and Filters, a compact map of the whole state, and the cities folded under
 * "Search by city". From 728px wide, the list and the map sit side by side under the search row.
 */
export function KarnatakaPage({
  language = 'en',
  intro,
  initialQuery = '',
  initialFiltersOpen = false,
  initialCityId,
  initialCitiesOpen,
}: KarnatakaPageProps) {
  const copy = COPY[language]
  const [query, setQuery] = useState(initialQuery)
  const [filters, setFilters] = useState<EventFilters>(DEFAULT_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(initialFiltersOpen)
  const [pick, setPick] = useState<Pick>(
    initialCityId ? { kind: 'city', cityId: initialCityId } : { kind: 'all' },
  )
  const [expanded, setExpanded] = useState(false)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [searchRow, setSearchRow] = useState<HTMLDivElement | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const wide = useMeasured(root, twoColumns, false)
  const searchAway = useSearchScrolledAway(searchRow, root)

  const today = todayISO()
  const visible = useMemo(
    () => CENTRES.filter((centre) => matchesFilters(centre.event, filters, today)),
    [filters, today],
  )
  const facets = useMemo(
    () => ({
      counts: facetCounts(EVENTS, filters, today),
      relevance: scopeFacets(EVENTS, today).relevance,
    }),
    [filters, today],
  )
  const result = useMemo(() => searchKarnataka(query, visible), [query, visible])
  const cities = useMemo(
    () =>
      CITIES.map((city) => ({
        city,
        count: visible.filter((centre) => centre.cityId === city.id).length,
      }))
        .filter(({ count }) => count > 0)
        .sort((a, b) => b.count - a.count || a.city.name.en.localeCompare(b.city.name.en)),
    [visible],
  )
  const focus = useMemo((): MapFocus => {
    if (pick.kind === 'centre') {
      const centre = CENTRES.find(({ id }) => id === pick.centreId)

      return centre ? { kind: 'centre', centre } : ALL
    }
    if (pick.kind === 'city') {
      const inCity = visible.filter((centre) => centre.cityId === pick.cityId)
      const centres = inCity.length ? inCity : CENTRES.filter((c) => c.cityId === pick.cityId)

      return { kind: 'city', city: cityById(pick.cityId), centres }
    }

    return ALL
  }, [pick, visible])

  const pickCity = (city: City) => {
    setPick({ kind: 'city', cityId: city.id })
    setQuery(city.name[language])
  }
  const pickCentre = (centre: Centre) => {
    setPick({ kind: 'centre', centreId: centre.id })
    setQuery(centre.area)
  }
  const clear = () => {
    setQuery('')
    setPick({ kind: 'all' })
    input.current?.focus()
  }
  const filterCount = activeFilterCount(filters)

  return (
    <section ref={setRoot} className="@container flex flex-col gap-4 text-foreground">
      {/* The page's own title is the host's heading: the widget opens on its instruction. */}
      {(intro ?? DEFAULT_INTRO[language]) && (
        <p className="text-lg font-medium text-balance">{intro ?? DEFAULT_INTRO[language]}</p>
      )}

      <div
        ref={setSearchRow}
        className="relative z-30 flex scroll-mt-4 flex-col gap-3 @min-sy-cols:flex-row @min-sy-cols:items-center"
      >
        <SearchBox
          copy={copy}
          defaultOpen={Boolean(initialQuery)}
          inputRef={input}
          language={language}
          result={result}
          value={query}
          onChange={setQuery}
          onClear={clear}
          onPickCentre={pickCentre}
          onPickCity={pickCity}
        />
        <div className="flex shrink-0 gap-2">
          {/* Unchanged from today: opens the calendar. */}
          <Button color="primary" variant="flat">
            <CalendarDays aria-hidden size={18} />
            {copy.calendar}
          </Button>
          <Button variant="bordered" onClick={() => setFiltersOpen(true)}>
            <Funnel aria-hidden size={18} />
            {copy.filters}
            {filterCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-primary-12 text-xs text-white dark:bg-primary-9">
                {filterCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 @min-sy-cols:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] @min-sy-cols:items-start">
        <div
          className={clsx(
            'overflow-clip border-divider',
            expanded
              ? 'fixed inset-0 z-40 bg-background'
              : 'relative h-[clamp(200px,30vh,250px)] rounded-2xl border @min-sy-cols:sticky @min-sy-cols:top-4 @min-sy-cols:order-last @min-sy-cols:aspect-[4/5] @min-sy-cols:h-auto @min-sy-cols:max-h-[calc(100vh-32px)]',
          )}
        >
          {hasToken ? (
            <KarnatakaMap centres={visible} focus={focus} onPickCentre={pickCentre} />
          ) : (
            <div className="grid h-full place-items-center p-4">
              <NeedsToken what="map" />
            </div>
          )}
          <Button
            className="absolute start-3 bottom-3"
            radius="full"
            size="sm"
            variant="floating"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <X aria-hidden size={16} /> : <Expand aria-hidden size={16} />}
            {expanded ? copy.close : copy.expandMap}
          </Button>
        </div>

        {/* Room at the foot while "Back to search" shows, so it never covers the last row's count. */}
        <div className={clsx('flex min-w-0 flex-col', searchAway && 'pb-16 @min-sy-cols:pb-0')}>
          <ListColumn
            key={String(initialCitiesOpen ?? wide)}
            cities={cities}
            citiesOpen={initialCitiesOpen ?? wide}
            copy={copy}
            focus={focus}
            language={language}
            visible={visible}
            onBack={(to) => {
              setPick(to)
              setQuery(to.kind === 'city' ? cityById(to.cityId).name[language] : '')
            }}
            onPickCentre={pickCentre}
            onPickCity={pickCity}
          />
        </div>
      </div>

      {searchAway && !expanded && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center">
          <Button
            className="pointer-events-auto"
            radius="full"
            size="sm"
            variant="floating"
            onClick={() => searchRow?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
          >
            {copy.backToSearch}
          </Button>
        </div>
      )}

      <FilterSheet
        copy={copy}
        facets={facets}
        open={filtersOpen}
        value={filters}
        onChange={setFilters}
        onOpenChange={setFiltersOpen}
      />
    </section>
  )
}

/** Under the map (beside it, wide): the cities folded away, one city's centres, or one centre. */
function ListColumn({
  focus,
  cities,
  citiesOpen,
  visible,
  copy,
  language,
  onPickCity,
  onPickCentre,
  onBack,
}: {
  focus: MapFocus
  cities: { city: City; count: number }[]
  citiesOpen: boolean
  visible: readonly Centre[]
  copy: Copy
  language: Language
  onPickCity: (city: City) => void
  onPickCentre: (centre: Centre) => void
  onBack: (to: Pick) => void
}) {
  if (focus.kind === 'all') {
    return (
      <Disclosure defaultOpen={citiesOpen} title={copy.searchByCity}>
        <List>
          {cities.map(({ city, count }) => (
            <ListItem
              key={city.id}
              count={count}
              label={city.name[language]}
              onClick={() => onPickCity(city)}
            />
          ))}
        </List>
      </Disclosure>
    )
  }

  if (focus.kind === 'city') {
    const centres = visible.filter((centre) => centre.cityId === focus.city.id)

    return (
      <div className="flex flex-col gap-2">
        <BackLink
          label={copy.backTo(copy.allOfKarnataka)}
          onClick={() => onBack({ kind: 'all' })}
        />
        <h3 className="text-xl font-semibold">{copy.centresIn(focus.city.name[language])}</h3>
        <List>
          {centres.map((centre) => (
            <ListItem
              key={centre.id}
              description={`${classLine(centre, language, copy)} · ${languageNames(centre, language)}`}
              label={centre.area}
              onClick={() => onPickCentre(centre)}
            />
          ))}
        </List>
      </div>
    )
  }

  const { centre } = focus
  const city = cityById(centre.cityId)

  return (
    <article className="flex flex-col gap-3">
      <BackLink
        label={copy.backTo(city.name[language])}
        onClick={() => onBack({ kind: 'city', cityId: city.id })}
      />
      <h3 className="text-xl font-semibold">{centre.area}</h3>
      <p className="text-base">{classLine(centre, language, copy)}</p>
      <p className="text-base text-gray-11">
        {centre.street}, {centre.area}, {city.name[language]} {centre.pin}
      </p>
      <p className="text-sm text-gray-11">{languageNames(centre, language)}</p>
      <Button
        className="self-start"
        href={`https://www.google.com/maps/dir/?api=1&destination=${centre.latitude},${centre.longitude}`}
        rel="noreferrer"
        target="_blank"
        variant="bordered"
      >
        {copy.directions}
      </Button>
    </article>
  )
}

function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button className="self-start" color="primary" variant="link" onClick={onClick}>
      <ChevronLeft aria-hidden size={18} />
      {label}
    </Button>
  )
}

/**
 * Whether the search row has scrolled up out of view while the page itself is still on screen:
 * when "Back to search" is worth offering. Shown only then, so it never sits over the first screen.
 */
function useSearchScrolledAway(searchRow: HTMLElement | null, page: HTMLElement | null) {
  const [above, setAbove] = useState(false)
  const [pageShown, setPageShown] = useState(true)

  useEffect(() => {
    if (!searchRow || !page) return

    const rowWatch = new IntersectionObserver(([entry]) =>
      setAbove(!entry.isIntersecting && entry.boundingClientRect.bottom < 0),
    )
    const pageWatch = new IntersectionObserver(([entry]) => setPageShown(entry.isIntersecting))

    rowWatch.observe(searchRow)
    pageWatch.observe(page)

    return () => {
      rowWatch.disconnect()
      pageWatch.disconnect()
    }
  }, [searchRow, page])

  return above && pageShown
}
