import type { FallbackAlign } from './FallbackRegion'
import type { VisibleActions } from './policy'

import { useTranslation } from 'react-i18next'
import { PhoneOutgoing } from 'lucide-react'

import { Button, controlSurface } from '@/components/atoms/Button'
import { Link } from '@/components/atoms/Link'
import { useReportModal } from '@/config/store'
import { telHref } from '@/lib/shape'

/**
 * `h-auto min-h-10 whitespace-normal py-2` relaxes the recipe's fixed height and no-wrap rule, so
 * a long international number wraps instead of overflowing a 375px sheet. ⚠ **The coarse-pointer
 * pair relaxes it a second time, and both are needed** (#432): the 44px tap floor is
 * `pointer-coarse:h-11`, which tailwind-merge does NOT cancel — a different variant, another key.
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
 * The controls a state may offer, read from the policy rather than a hard-coded list (issue #89),
 * so the app-level fallback, the drawer fallback and the empty lists can differ in chrome without
 * drifting on what a given state allows.
 *
 * These are the ACTIONS: they operate on the screen you are looking at, and sit outside the
 * banner so they cannot inherit its tint or read as part of the sentence. The onward link is not
 * one, and stays inside the banner (`OnwardLink`, in `FallbackPanel.tsx`). The order is by
 * weight, the report action last.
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
          {t('errors.page.retry')}
        </Button>
      )}
      {actions.contact && contact && (
        // The NUMBER is the label, not "Contact": on touch it dials, and on desktop a bare
        // `tel:` link is a dead end, so a desktop viewer needs the number on screen to read and
        // copy. A real anchor rather than an onClick, for the same reason. (The event panel
        // solves this with a popover, which needs a circle to hang off; this row has buttons.)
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
      {/* A way to tell us, when the fault is ours rather than the link's; it carries the
          thrown message as report context (issue #79). Suppressed for `offline`, and only
          while something else is on offer: connectivity is not ours to fix, and the report
          POST (#80) needs the same network that just failed. */}
      {actions.report && (
        // `flat`, not `ghost`. In the same row as another button, a ghost variant
        // would read as disabled next to a filled one. `neutral` keeps its lower
        // weight instead.
        <Button color="neutral" variant="flat" onClick={() => openReport(reportContext)}>
          {t('errors.report.title')}
        </Button>
      )}
    </div>
  )
}
