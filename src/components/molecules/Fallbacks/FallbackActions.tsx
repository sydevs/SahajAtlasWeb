import type { RecoveryOffer } from '@/hooks/use-recovery-offer'
import type { FallbackAlign } from './FallbackRegion'
import type { VisibleActions } from './policy'

import { CircleFlag } from 'react-circle-flags'
import { useTranslation } from 'react-i18next'
import { PhoneOutgoing } from 'lucide-react'

import { Button, controlSurface } from '@/components/atoms/Button'
import { Link } from '@/components/atoms/Link'
import { useReportModal } from '@/config/store'
import { FLAG_CDN_URL } from '@/lib/flag-cdn'
import { telHref } from '@/lib/shape'

/** The onward rung's label. `kind` picks the sentence. The offer carries the name. */
const offerLabel = (t: ReturnType<typeof useTranslation>['t'], offer: RecoveryOffer) => {
  switch (offer.kind) {
    case 'countries':
      return t('common.errors.browse_countries')
    case 'city':
      return t('countries.near_city', { city: offer.name })
    case 'country-site':
      return t('search.country_site.cta', { country: offer.name })
    default:
      return t('common.errors.see_region', { region: offer.name })
  }
}

/**
 * Where `onward` leads: a link INSIDE the sentence's banner, not a button beside it. It
 * is the one control that continues the sentence, rather than acting on it. For
 * example: "we couldn't find that place… see events in Belgium." Read as one thought,
 * it needs the banner's own tint and its own line, not the weight of a filled button
 * competing with a retry that is not there.
 *
 * This is an anchor, never a `<Button href>`. The widget runs under its own router,
 * inside someone else's page. A plain `<a href="/gb">` there would navigate the HOST
 * document away. The `Link` atom routes internally instead. It stamps the depth and
 * camera that the drawer stack's back-navigation depends on.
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

/**
 * The contact action is an anchor wearing a button's skin. `tel:` is a real href a
 * viewer may want to long-press or copy, so it is not faked with an onClick handler.
 * `h-auto min-h-10 whitespace-normal py-2` relaxes the recipe's fixed height and its
 * no-wrap rule. This lets a long international number wrap, instead of overflowing a
 * 375px sheet.
 *
 * ⚠ **The coarse-pointer pair relaxes it a second time, and both are needed** (#432). The
 * recipe's 44px tap floor is `pointer-coarse:h-11`, which tailwind-merge does NOT cancel with
 * the `h-auto` above — a different variant is a different key — so without this the number is
 * pinned to 44px on exactly the phone where it wraps. `min-h` keeps the floor while letting it
 * grow.
 */
const callSkin = controlSurface({
  color: 'primary',
  variant: 'flat',
  className: 'h-auto min-h-10 whitespace-normal py-2 pointer-coarse:h-auto pointer-coarse:min-h-11',
})

/** Who to call when a class cannot be joined: the organiser on the event. */
export type FallbackContact = { phone: string; name?: string | null }

export type FallbackActionsProps = {
  /** The result of `visibleActions` — what the policy AND the surface both allow. */
  actions: VisibleActions
  /** The organiser's number, for the `contact` action. */
  contact?: FallbackContact
  /** The thrown message, carried into the report as context (issue #79). */
  reportContext: string
  /** Reset the boundary and re-run the failed query. */
  resetErrorBoundary?: () => void
  /** Follows the panel's posture. This stops the buttons floating centred under
   *  left-aligned copy. Defaults to `center`, matching `FallbackPanel`. */
  align?: FallbackAlign
}

/**
 * The controls a state may offer. This function reads them from the policy, not from
 * a hard-coded list (issue #89). So the app-level fallback, the drawer fallback, and
 * the empty lists can differ in chrome, without ever drifting on what a given state
 * allows.
 *
 * These are the ACTIONS: things that operate on the screen you are looking at. They
 * sit outside the banner, so they cannot inherit its tint or read as part of the
 * sentence. One control is not an action: the onward link. It stays inside the banner
 * (`OnwardLink`). The order is by weight: the action most likely to help comes first,
 * and the report action comes last.
 */
export function FallbackActions({
  actions,
  contact,
  reportContext,
  resetErrorBoundary,
  align = 'center',
}: FallbackActionsProps) {
  const { t } = useTranslation()
  const openReport = useReportModal((state) => state.openReport)

  // `visibleActions` is the single answer for what shows. It already accounts
  // for whether a filter set exists to drop, and for whether this atlas has a report form
  // to send to at all. Nothing here re-derives that.
  if (!actions.retry && !actions.report && !(actions.contact && contact)) return null

  // This is one wrappable row, not a column. These buttons are peers: a way
  // forward, and a way to tell us. Stacking short buttons vertically would read
  // as a list of steps, not a choice.
  return (
    <div
      className={`flex w-full flex-wrap items-center gap-2 ${
        align === 'start' ? 'justify-start' : 'justify-center'
      }`}
    >
      {actions.retry && (
        // `primary` here, while report uses `neutral`. Both sit in the same row. The
        // one more likely to help must carry more weight than the one of last
        // resort.
        <Button color="primary" variant="flat" onClick={resetErrorBoundary}>
          {t('common.errors.retry')}
        </Button>
      )}
      {actions.contact && contact && (
        // The NUMBER is the label, not "Contact". On touch, it dials. On desktop, a
        // bare `tel:` link is a dead end. So a desktop viewer needs the number on
        // screen, to read and copy, rather than hidden behind the press. (The event
        // panel solves the same problem with a popover, which needs a circle to hang
        // off. This row has buttons instead.) The accessible name states what the
        // control does.
        <Link
          // The number is in the name as well as on screen: it is this link's visible
          // text, and a name that dropped it would leave a speech-input viewer with
          // nothing to say (WCAG 2.5.3).
          aria-label={[t('event.actions.contact'), contact.name, contact.phone]
            .filter(Boolean)
            .join(' — ')}
          className={callSkin}
          color="neutral"
          href={telHref(contact.phone)}
        >
          <PhoneOutgoing size={18} />
          {contact.phone}
        </Link>
      )}
      {/* A way to tell us, when the fault is ours rather than the link's. It
          carries the thrown message as report context (issue #79). Suppressed for
          `offline`: connectivity is not ours to fix, and the report POST (#80) needs
          the same network that just failed. This suppresses only while something
          else is on offer. */}
      {actions.report && (
        // `flat`, not `ghost`. In the same row as another button, a ghost variant
        // would read as disabled next to a filled one. `neutral` keeps its lower
        // weight instead.
        <Button color="neutral" variant="flat" onClick={() => openReport(reportContext)}>
          {t('common.report.title')}
        </Button>
      )}
    </div>
  )
}
