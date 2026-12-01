import { useApproxLocation } from '@/config/store'
import { isoCountryCode } from '@/lib/shape'
import { browserRegion } from '@/lib/time'

/**
 * The viewer's country as an ISO alpha-2 code: the approximate location's country first, then the
 * region the browser's first language names (`pt-BR` → `BR`), else `undefined`.
 *
 * The browser's region is read rather than the active locale's subtag, which almost never carries
 * one — most of our locales are language-only (`en`, `ru`) — so a visitor had no country at all
 * until the IP lookup landed. One browser-derived region now serves this and every format
 * decision (`browserRegion`). A region outside ISO alpha-2, such as `es-419`, yields none.
 */
export function useViewerCountry(): string | undefined {
  const countryCode = useApproxLocation((s) => s.location?.countryCode)

  return countryCode ?? isoCountryCode(browserRegion())
}
