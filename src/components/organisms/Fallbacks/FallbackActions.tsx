import type { AlertAction } from '@/components/atoms/Alert/Alert'
import type { IconType } from '@/components/atoms/props'
import type { RecoveryOffer } from '@/hooks/use-recovery-offer'
import type { VisibleActions } from './policy'

import { clsx } from 'clsx'
import { Flag, Globe, MapPin, Phone, RotateCw } from 'lucide-react'
import { CircleFlag } from 'react-circle-flags'
import { useTranslation } from 'react-i18next'

import { useReportModal } from '@/config/store'
import { FLAG_CDN_URL } from '@/lib/flag-cdn'
import { telHref } from '@/lib/shape'

/**
 * The one thing a panel offers next: a place to go, which `useRecoveryOffer` chooses unless the
 * caller knows better; a person to call; or an action or a link of the caller's own, such as the
 * next class's week or the online classes.
 */
export type FallbackOffer =
  | RecoveryOffer
  | { kind: 'contact'; phone: string; name?: string | null }
  | { kind: 'action'; label: string; icon?: IconType; onClick: () => void }
  | { kind: 'link'; label: string; icon?: IconType; path: string }

type Translate = ReturnType<typeof useTranslation>['t']

const offerIcon = { countries: Globe, city: MapPin, region: MapPin } as const

const flags = new Map<string, IconType>()

/** A country's flag as an `icon`: one component per country, so it never remounts on a render. */
function flagIcon(countryCode: string): IconType {
  const code = countryCode.toLowerCase()
  const known = flags.get(code)

  if (known) return known

  const CountryFlag: IconType = ({ className, ...props }) => (
    <CircleFlag
      {...props}
      cdnUrl={FLAG_CDN_URL}
      className={clsx(className, 'rounded-full border border-divider bg-divider')}
      countryCode={code}
      // The flag SVG loads from our own origin (`cdnUrl`), but the request
      // still must not carry the embedding host's URL as a referrer.
      referrerPolicy="no-referrer"
    />
  )

  flags.set(code, CountryFlag)

  return CountryFlag
}

/** The offer's label. `kind` picks the sentence. The offer carries the name. */
const offerLabel = (t: Translate, offer: RecoveryOffer) => {
  switch (offer.kind) {
    case 'countries':
      return t('errors.page.browse_countries')
    case 'city':
      return t('countries.near_city', { city: offer.name })
    case 'country-site':
      return t('search.country_site.cta', { country: offer.name })
    default:
      return t('errors.page.see_region', { region: offer.name })
  }
}

const offerAction = (t: Translate, offer: FallbackOffer): AlertAction => {
  switch (offer.kind) {
    case 'action':
      return { label: offer.label, icon: offer.icon, onClick: offer.onClick }
    case 'link':
      return { label: offer.label, icon: offer.icon, href: offer.path }
    // The NUMBER is in the label: on touch the link dials, and on a computer a bare `tel:` link
    // is a dead end, so that viewer needs the number on screen to read and copy.
    case 'contact':
      return {
        label: offer.name
          ? t('errors.page.call_named', { name: offer.name, phone: offer.phone })
          : t('errors.page.call', { phone: offer.phone }),
        icon: Phone,
        href: telHref(offer.phone),
      }
    // The country-site rung leaves the widget entirely, so it opens a new tab.
    case 'country-site':
      return {
        label: offerLabel(t, offer),
        icon: flagIcon(offer.countryCode),
        href: offer.path,
        external: true,
      }
    default:
      return { label: offerLabel(t, offer), icon: offerIcon[offer.kind], href: offer.path }
  }
}

export type FallbackActionsOptions = {
  /** The result of `visibleActions` — what the policy AND the surface both allow. */
  actions: VisibleActions
  /**
   * The filter ways out, for a list the filters emptied. Passed in, because they read the feed
   * and this file loads with every embed through `ErrorFallback`, which never offers them.
   */
  filterActions?: AlertAction[]
  /** Where to go, whom to call or what to do next. */
  offer?: FallbackOffer
  /** The thrown message, carried into the report as context (issue #79). */
  reportContext: string
  /** Reset the boundary and re-run the failed query. */
  resetErrorBoundary?: () => void
}

/**
 * Every way out a state may offer, read from the policy rather than a hard-coded list (issue
 * #89), as the banner's `actions`. The order is by weight, most likely to help first and the
 * report last.
 */
export function useFallbackActions({
  actions,
  filterActions = [],
  offer,
  reportContext,
  resetErrorBoundary,
}: FallbackActionsOptions): AlertAction[] {
  const { t } = useTranslation()
  const openReport = useReportModal((state) => state.openReport)

  return [
    actions.retry && {
      label: t('errors.page.retry'),
      icon: RotateCw,
      onClick: () => resetErrorBoundary?.(),
    },
    actions.onward && offer && offerAction(t, offer),
    ...(actions.filters ? filterActions : []),
    // A way to tell us, when the fault is ours rather than the link's. Suppressed for `offline`:
    // the report POST (#80) needs the same network that just failed.
    actions.report && {
      label: t('errors.report.title'),
      icon: Flag,
      onClick: () => openReport(reportContext),
    },
  ].filter((action): action is AlertAction => !!action)
}
