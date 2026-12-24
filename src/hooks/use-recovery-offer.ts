import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router'

import { useLocale } from './use-locale'

import atlasAuth from '@/config/api/auth'
import { clientQuery } from '@/config/api'
import { useRegions } from '@/hooks/use-regions'
import { regionRoute } from '@/config/api/fetch'
import { useApproxLocation } from '@/config/store'
import {
  homeRegionOf,
  isCanonicalPath,
  nearestKnownRegion,
  searchPath,
  slugPlaceName,
} from '@/lib/shape'
import { reportInternalError } from '@/lib/report'

/**
 * This is somewhere real to send a viewer whose link is dead: a route, plus what to call it.
 * `kind` picks the label. The caller does the translating.
 */
export type RecoveryOffer =
  | { kind: 'region'; path: string; name: string }
  | { kind: 'city'; path: string; name: string }
  | { kind: 'countries'; path: string }
  // This is the one rung that leaves the widget.
  // A country listing no programs at all has its own national site, which does carry local contact details. See issue #82.
  // The ladder below never chooses this rung. `useCountrySite` decides it, and the caller passes it in.
  // It is still an onward offer, so it renders through the same action row, not as its own component.
  | { kind: 'country-site'; path: string; name: string; countryCode: string }

/**
 * The one destination a not-found screen offers, chosen from the first rung that resolves (#89). It
 * composes cached reads with the pure `nearestKnownRegion` walker, exactly as `useCountrySite`
 * composes `['regions', locale]` with `countryHasPrograms`. The rungs, in the order they actually
 * help: the nearest ancestor in the URL the region tree still knows, the host's configured home
 * region, the visitor's approximate town, then the country list — which names nowhere in
 * particular, so it is last, and always exists, so it is the floor a not-found screen can never
 * fall through.
 *
 * A cache miss costs a rung, never an answer, and any internal failure degrades to the floor rather
 * than throwing: this runs inside an error fallback, where a throw would blank someone else's page.
 */
export const useRecoveryOffer = (): RecoveryOffer => {
  const location = useLocation()
  // `enabled: false` on both means this reads the cache and never fetches. This renders inside an
  // error fallback: on a `server` or `offline` failure the backend is already what broke, so
  // re-issuing an authenticated read from the screen explaining the outage would amplify it, and on
  // a 401 would re-send the API key that was just rejected. Both warm at bootstrap regardless.
  const { data: regions } = useRegions({ enabled: false })
  const { data: client } = useQuery({ ...clientQuery(atlasAuth.apiKey), enabled: false })
  const guess = useApproxLocation((s) => s.location?.place)
  const { countryName } = useLocale()

  return useMemo(() => {
    const countries: RecoveryOffer = { kind: 'countries', path: '/' }

    try {
      // Rung 1: the nearest ancestor the tree confirms — evidence about THIS navigation, linked by
      // the node's canonical `webPath` rather than the URL prefix, which may be a legacy chain. It
      // checks EXISTENCE, not events: the wholesale tree carries no counts, so a region whose
      // programs have all ended still lands on `EmptyEventList`, a real place, not a dead end.
      if (regions) {
        const slug = nearestKnownRegion(
          location.pathname,
          new Set(regions.map((region) => region.slug)),
        )
        const node = slug ? regions.find((region) => region.slug === slug) : undefined

        if (node) {
          return {
            kind: 'region',
            path: regionRoute(node),
            name: slugPlaceName(node.slug, node, countryName),
          }
        }
      }

      // Rung 2: the host's home region — evidence about the SITE rather than this navigation, so it
      // ranks below rung 1, and `AppShell` already suspends on the client record, so it costs no
      // request. `!== '/'` because the root is the last rung's job; `!== location.pathname` because
      // a France-scoped embed whose France listing has emptied would link back to this very page.
      const home = typeof client?.region === 'object' ? client.region : undefined
      const homePath = homeRegionOf(client)

      if (home && homePath && homePath !== '/' && !isCanonicalPath(location.pathname, homePath)) {
        // The client's copy of its region carries no `isoCode`; the tree's names a country.
        const node = regions?.find((region) => region.id === home.id) ?? home

        return {
          kind: 'region',
          path: homePath,
          name: slugPlaceName(home.slug, node, countryName),
        }
      }

      // Rung 3: the visitor's approximate town, loaded beside the widget, so an error screen fires
      // no request for it; if that load failed too, this rung is simply skipped.
      if (guess) return { kind: 'city', path: searchPath(guess.center), name: guess.city }

      return countries
    } catch (error) {
      // A malformed `webPath`, or an unexpected region shape, degrades to the floor, which needs no data at all.
      // This records why, so a broken rung does not hide for months.
      reportInternalError(error, 'useRecoveryOffer')

      return countries
    }
  }, [location.pathname, regions, client, guess, countryName])
}
