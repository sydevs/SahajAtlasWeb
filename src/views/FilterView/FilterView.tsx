import { useLocation, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { DrawerBody, DrawerFooter, STICKY_FOOTER_CLEARANCE } from '@/components/atoms/Drawer'
import { SearchFilters } from '@/components/organisms'
// By folder path, not the tier barrel: this view's spec stubs that barrel's form, and the foot
// under test has to be the real one.
import { FilterFoot } from '@/components/organisms/SearchFilters'
import { regionQuery } from '@/config/api'
import { useIsWideWidget } from '@/config/responsive'
import { useFilterEditor } from '@/hooks/use-filter-editor'
import { useFilterCounts } from '@/hooks/use-filter-counts'
import { useLocale } from '@/hooks/use-locale'
import { useOfferedPlace } from '@/hooks/use-offered-place'
import { useMapController } from '@/hooks/use-map-controller'
import { pageRegion, parseBounds, parseCenter } from '@/lib/shape'
import { NavHeader } from '@/views/nav'
import { useDrawerControl, useFrameOnTop } from '@/views/shared'

/**
 * The filter form, at route `/filters`, `/search/filters` when stacked over a search, or
 * `<region-path>/filters` over a region. With nothing picked its button reads Close; with an
 * answer, "Show N classes" beside Clear filters; when nothing matches it says so and offers the
 * one removal that brings the most classes back.
 *
 * There is no draft: every tap writes the URL, the single source of truth the list, the map and
 * the counts all read, so the markers behind the sheet and the footer's number move with each tap.
 * Closing, by the footer's button, the X, a swipe or Esc, shows the matching classes (`backStep`).
 */
export function FilterView() {
  const { t } = useTranslation()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { locale } = useLocale()
  const control = useDrawerControl()
  const { filters, write, clear, answers } = useFilterEditor('drawer')
  const originRegion = pageRegion(location.pathname)
  const facets = useFilterCounts(filters)
  const offered = useOfferedPlace(answers.region, { filters, facets })

  // A fresh link to the filters has no view beneath that framed the map, so the filters frame
  // their own place, once.
  const { frameRegion, frameSearch, hasMap } = useMapController()
  const { data: place } = useQuery({
    ...regionQuery(originRegion ?? '', locale),
    enabled: originRegion !== null && !control.overlay,
  })
  const center = searchParams.get('center')
  const bbox = searchParams.get('bbox')

  useFrameOnTop(
    ({ isEntry }) => {
      if (!isEntry || control.overlay) return
      if (place) frameRegion(place)
      else if (center) frameSearch({ bbox: parseBounds(bbox), center: parseCenter(center) })
    },

    [place],
  )

  // On the phone sheet the bar is pinned to the screen's bottom edge, so the way out stays in
  // reach whatever the sheet's height. The calendar's overlay fills the screen, so its own end is
  // already there.
  const isWide = useIsWideWidget()
  const sticky = hasMap && !isWide && !control.overlay

  return (
    <>
      {/* The filters sit over the page they narrow, so they close back onto it with an X. */}
      <NavHeader close title={t('filters.chrome.title')} />
      <DrawerBody fitSheet className={`px-gutter py-4 ${sticky ? STICKY_FOOTER_CLEARANCE : ''}`}>
        <SearchFilters facets={facets} place={offered} value={filters} onChange={write} />
      </DrawerBody>
      <FilterFoot
        answers={answers}
        facets={facets}
        footer={(rows) => (
          <DrawerFooter className="border-t border-divider px-gutter py-3" sticky={sticky}>
            {/* A wrapper, so the pinned bar's safe-area spacer takes no gap of its own. */}
            <div className="flex flex-wrap items-center gap-2">{rows}</div>
          </DrawerFooter>
        )}
        value={filters}
        onChange={write}
        onClear={clear}
        onDone={(answered) => (answered ? control.showResults() : control.dismiss())}
      />
    </>
  )
}
