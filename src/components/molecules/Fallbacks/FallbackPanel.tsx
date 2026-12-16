import type { ReactNode } from 'react'
import type { RecoveryOffer } from '@/hooks/use-recovery-offer'
import type { FallbackActionsProps, FallbackContact } from './FallbackActions'
import type { FallbackAlign } from './FallbackRegion'
import type { FallbackKind, FallbackPolicy, FallbackValues } from './policy'

import clsx from 'clsx'
import { CircleFlag } from 'react-circle-flags'
import { ErrorBoundary } from 'react-error-boundary'
import { useTranslation } from 'react-i18next'

import { FallbackActions } from './FallbackActions'
import { CENTERED_BODY, FallbackRegion, START_BODY } from './FallbackRegion'
import { useFallbackDisplay, visibleActions } from './policy'

import { Alert } from '@/components/atoms/Alert/Alert'
import { Link } from '@/components/atoms/Link'
import { useReportForm } from '@/hooks/use-report-form'
import { useRecoveryOffer } from '@/hooks/use-recovery-offer'
import { FLAG_CDN_URL } from '@/lib/flag-cdn'
import { reportInternalError } from '@/lib/report'

/** The rung that needs no data at all, and so can always be offered. */
const COUNTRIES_OFFER: RecoveryOffer = { kind: 'countries', path: '/' }

/** The onward rung's label. `kind` picks the sentence. The offer carries the name. */
const offerLabel = (t: ReturnType<typeof useTranslation>['t'], offer: RecoveryOffer) => {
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

/**
 * Where `onward` leads: a link INSIDE the sentence's banner, not a button beside it — the one
 * control that continues the sentence rather than acting on it ("we couldn't find that place… see
 * events in Belgium"). Read as one thought, it needs the banner's own tint and its own line, not
 * the weight of a filled button competing with a retry that is not there.
 *
 * An anchor, never a `<Button href>`: the widget runs under its own router inside someone else's
 * page, so a plain `<a href="/gb">` would navigate the HOST document away. The `Link` atom routes
 * internally, and stamps the depth and camera the drawer stack's back-navigation depends on.
 */
export function OnwardLink({ offer }: { offer: RecoveryOffer }) {
  const { t } = useTranslation()

  return (
    <Link
      // ⚠ Step 12, over the atom's own step 11, because of the surface under it: this link
      // renders INSIDE the neutral Alert, whose `gray-3` tint takes `primary-11` to 4.36:1 —
      // the ramp guarantees step 11 against steps 1 and 2, not 3 (#432).
      className="mt-2 text-sm font-medium text-primary-12"
      color="primary"
      href={offer.path}
      // The country-site rung leaves the widget entirely. So it gets the external
      // treatment: a new tab, the atom's safe `rel`, and the anchor glyph that shows
      // this.
      isExternal={offer.kind === 'country-site'}
      showAnchorIcon={offer.kind === 'country-site'}
    >
      {offer.kind === 'country-site' && (
        <CircleFlag
          cdnUrl={FLAG_CDN_URL}
          className="h-5 w-5 shrink-0 rounded-full border border-divider bg-divider"
          countryCode={offer.countryCode.toLowerCase()}
          // The flag SVG loads from our own origin (`cdnUrl`), but the request
          // still must not carry the embedding host's URL as a referrer.
          referrerPolicy="no-referrer"
        />
      )}
      {offerLabel(t, offer)}
    </Link>
  )
}

type FallbackShellProps = FallbackActionsProps & {
  policy: FallbackPolicy
  message: string
  /** Where onward leads, resolved by `useRecoveryOffer` or supplied by the caller. */
  offer?: RecoveryOffer
  /** The caller's own onward control, in place of the offer's link. */
  onward?: ReactNode
  /** The geocoder, when the actions allow one. */
  children?: ReactNode
}

/**
 * The presentation layer, with nothing that can fail: the sentence in its register (carrying the
 * onward link), the action row beneath it, and a field when offered. The live body and the floor
 * it degrades to both render this, so the two cannot look like different screens. ONE column at
 * ONE width — left to shrink-wrap, each part came out a different width on a centre line.
 */
function FallbackShell({
  policy,
  message,
  offer,
  onward,
  align = 'center',
  children,
  ...actionProps
}: FallbackShellProps) {
  return (
    <FallbackRegion className={align === 'start' ? START_BODY : CENTERED_BODY} message={message}>
      <div
        className={clsx('flex w-full flex-col items-start gap-3', align !== 'start' && 'max-w-xs')}
      >
        {/* `textAlign="left"` is set explicitly, not left to the default. The
            centred posture sets `text-center` on the container. A sentence centred
            inside its own banner is harder to read, and costs the onward link its
            left edge. */}
        <Alert
          align="start"
          className="w-full"
          color={policy.color}
          description={message}
          role={policy.color === 'danger' ? 'alert' : 'status'}
          textAlign="left"
        >
          {actionProps.actions.onward && (onward ?? (offer && <OnwardLink offer={offer} />))}
        </Alert>
        <FallbackActions {...actionProps} align={align} />
        {/* `text-start` for the same reason, and here it is functional. A centred
            placeholder in an input reads as a broken field. The field carries its
            own prompt ("Or search for a place"), so it needs no label line above
            it. */}
        {actionProps.actions.search && children && (
          <div className="w-full text-start">{children}</div>
        )}
      </div>
    </FallbackRegion>
  )
}

/** Layer 2: the only part that reads data. Split out so a throw here costs only the
 *  offer and the field, never the sentence or the frame around it. This also means the
 *  ladder runs only where its answer can render (see `FallbackPanel`). */
function FallbackBody(props: FallbackShellProps) {
  const laddered = useRecoveryOffer()

  return <FallbackShell {...props} offer={props.offer ?? laddered} />
}

export type FallbackPanelProps = {
  /** Which row of `ERROR_POLICY` governs the copy, the register and the controls. */
  kind: FallbackKind
  /** Interpolation for the row's sentence — see `FallbackValues`. */
  values?: FallbackValues
  /**
   * The sentence itself, when another owner holds its copy. Only `unavailable` uses it: its four
   * reasons (full / ended / closed / hidden) are already resolved by `useEventDisplay`'s status
   * table, and copying them into `ERROR_POLICY` would recreate the hand-agreement that table
   * exists to remove. Not a general escape hatch — every other row's copy stays in the table.
   */
  message?: string
  /** The organiser to put a viewer in touch with, for the `contact` action. */
  contact?: FallbackContact
  /** The thrown message, for the report CTA. Absent for an empty list: nothing threw. */
  reportContext?: string
  /**
   * Where `onward` leads, when the caller knows better than the recovery ladder. This
   * is the country-site rung, decided from the searched country rather than the URL's
   * ancestry. When omitted, the ladder chooses instead.
   */
  offer?: RecoveryOffer
  /**
   * An onward step that is not a place: a control of the caller's own in the sentence's banner,
   * where the offer's link would go, such as the calendar's "Next class". No ladder runs then.
   */
  onward?: ReactNode
  resetErrorBoundary?: () => void
  /**
   * Where the panel sits in its body. `center` (the default) suits a drawer whose
   * whole content this replaces. `start` suits the LIST views, where the fallback
   * stands in for content that begins at the top-left. Centring it there would move
   * the sentence away from where the reader is already looking.
   */
  align?: FallbackAlign
  /** The surface already leads with a geocoder, so this must not draw a second one. */
  hasSearchChrome?: boolean
  /**
   * The geocoder for the `search` action, passed in rather than imported. It wraps a
   * Mapbox custom element that lives in the organisms layer, and this component also
   * renders from organisms. A caller that cannot supply one simply omits it.
   */
  children?: ReactNode
}

/**
 * The one body every state with no content renders: a dead link, a broken query, an empty list
 * (issue #89). What it says and what it offers come entirely from `ERROR_POLICY`, so those three
 * cannot drift apart.
 *
 * Built in layers, because THE FALLBACK MUST NEVER THROW: a throw here would escape to the
 * app-level boundary and blank the whole widget inside someone else's page. Layer 1, copy and
 * policy, is pure and defaults to the `unknown` row. Layer 2, the offer and the geocoder, sits
 * behind its OWN boundary and degrades to the floor rung, reporting why through
 * `reportInternalError`. It never degrades to `null`: this IS the screen.
 */
export function FallbackPanel({
  kind,
  values,
  message,
  reportContext,
  offer,
  onward,
  contact,
  resetErrorBoundary,
  align,
  hasSearchChrome,
  children,
}: FallbackPanelProps) {
  const { policy, message: rowText } = useFallbackDisplay(kind, values)
  const { enabled: reportEnabled } = useReportForm()
  const actions = visibleActions(policy, {
    canRetry: !!resetErrorBoundary,
    canContact: !!contact,
    canReport: reportEnabled,
    hasSearchChrome,
  })
  const text = message ?? rowText

  const shared = {
    policy,
    message: text,
    contact,
    reportContext: reportContext ?? text,
    resetErrorBoundary,
    align,
    actions,
    offer,
    onward,
  }

  // Only the rows that can SHOW a rung pay the cost of resolving one: eight of the fourteen
  // policy rows set `onward: false`, and three of those — the two empty-list rows and the country
  // offer — render during normal operation, where the ladder's cache reads would be pure waste.
  // Hook order is per-component, so the branch must sit BETWEEN two components, not inside one.
  if (!actions.onward || offer || onward)
    return <FallbackShell {...shared}>{children}</FallbackShell>

  return (
    <ErrorBoundary
      fallbackRender={() => (
        // The floor keeps layer 1's retry and report actions, dropping only what the ladder and
        // the geocoder contribute: a DATA failure — a rejected cache read, an unexpected region
        // shape. Not a missing Router, since this rung's own `Link` calls `useLocation` and would
        // throw the same way; a plain `<a href="/">` instead would navigate the HOST page away.
        <FallbackShell
          {...shared}
          actions={{ ...actions, search: false }}
          offer={COUNTRIES_OFFER}
        />
      )}
      onError={(cause) => reportInternalError(cause, 'FallbackPanel')}
    >
      <FallbackBody {...shared}>{children}</FallbackBody>
    </ErrorBoundary>
  )
}
