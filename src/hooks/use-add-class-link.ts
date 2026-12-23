import { useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { regionsQuery } from '@/config/api'
import { useIsWideWidget } from '@/config/responsive'
import { useLocale } from '@/hooks/use-locale'
import { useMapController } from '@/hooks/use-map-controller'
import {
  addClassPath,
  baseStackEntry,
  isCalendarFullWidth,
  isFilterOverlay,
  isSubmitEntry,
  placeInStack,
  resolveStack,
  slugPlaceName,
} from '@/lib/shape'

/**
 * The way into the add-a-class flow from a place: where it opens, and the words for it — "Add a
 * class in London to the map", or "Add a class to the map" with no place. A venue is named by the
 * town it stands in, since nobody adds a class "in Balham Library".
 *
 * The place defaults to the route's deepest one, so a caller with a region node passes it — its
 * `path` is canonical where a typed or old URL's is not — and every other caller passes nothing.
 *
 * Names come from the region tree already in the cache, never a fetch: a miss costs the place's
 * name in the sentence, not the way in.
 */
export function useAddClassLink(place?: { slug: string; path: string }): {
  href: string
  label: string
  /** The one line under it: who checks a class before it appears. */
  description: string
} {
  const { t } = useTranslation()
  const { countryName } = useLocale()
  const { pathname } = useLocation()
  const { data: regions } = useQuery({ ...regionsQuery(), enabled: false })
  const from = place ?? placeInStack(resolveStack(pathname))
  const node = from && regions?.find((region) => region.slug === from.slug)
  // The tree is read for a venue's parent; the name itself is the one rule's.
  const named =
    node?.level === 'venue' ? regions?.find((region) => region.id === node.parent) : node
  const name = named && slugPlaceName(named.slug, named, countryName)

  return {
    href: addClassPath(from?.path),
    label: name ? t('countries.add_class_in', { place: name }) : t('countries.add_class'),
    description: t('countries.add_class_hint'),
  }
}

/**
 * The map's "Add a class" button (#147): on a wide map only, where the panel sits beside the map
 * and the corner is free. `null` where it hides — a phone or a narrow embed, a map-less one,
 * while the flow is open, and under the full-width calendar or the filters' own drawer, which
 * cover that corner.
 */
export function useAddClassButton(): { href: string; label: string; name: string } | null {
  const { t } = useTranslation()
  const isWide = useIsWideWidget()
  const { hasMap } = useMapController()
  const { pathname } = useLocation()
  const entries = resolveStack(pathname)
  const place = placeInStack(entries)
  const link = useAddClassLink(place)
  const covered =
    isSubmitEntry(entries.at(-1)) ||
    isFilterOverlay(entries, hasMap) ||
    isCalendarFullWidth(baseStackEntry(entries, hasMap), isWide)

  if (!isWide || !hasMap || covered) return null

  const label = t('submit.chrome.title_add')

  return { href: link.href, label, name: place ? link.label : label }
}
