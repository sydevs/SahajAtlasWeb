import { Suspense, lazy, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'

import { Alert } from '@/components/atoms/Alert'
import { DrawerBody, DrawerFooter, STICKY_FOOTER_CLEARANCE } from '@/components/atoms/Drawer'
import { Link } from '@/components/atoms/Link'
import { EventMetadata, ResetErrorBoundary } from '@/components/molecules'
// This imports leaf files, not the folder index. The index re-exports EventDetails, and
// importing it statically here would pull the lazy-loaded panel chunk — DOMPurify and action
// wiring — back into the main bundle.
import { EventHeader } from '@/components/organisms/EventDetails/EventHeader'
import {
  EventRegisterBar,
  hasRegisterSlot,
} from '@/components/organisms/EventDetails/EventRegister'
import { ReportDetailsLink } from '@/components/organisms/EventDetails/ReportDetailsLink'
import { useEventDisplay } from '@/hooks/use-event-display'
import { eventQuery } from '@/config/api'
import { useIsWideWidget } from '@/config/responsive'
import { useLocale } from '@/hooks/use-locale'
import { usePostEventFeedback } from '@/hooks/use-post-event-feedback'
import { useWidgetMode } from '@/config/mode'
import { parentOf } from '@/lib/shape'
import { NavRow } from '@/views/nav'
import { useDrawerControl, useFrameEventOnTop } from '@/views/shared'
import { ErrorPanel } from '@/views/fallbacks'
import { SkeletonBody } from '@/components/organisms/Skeleton/Skeleton'
import { useInlineAbove, useInlineAside } from '@/hooks/use-inline-aside'

// Keeps DOMPurify (`organisms/EventDetails/sanitize.ts`) and the action-row wiring out of the main
// chunk, and mints a NEW lazy per attempt: React caches a lazy component's REJECTED payload
// forever, so a module-scope one would leave the boundary's "Try again" re-throwing the stored
// rejection instantly — the visibly-does-nothing button issue #89 removed.

// It clears React's cache, not the browser's module map, which records a FAILED fetch per URL: a
// chunk that 404'd or was blocked by the host's CSP never recovers, only a transient render throw
// inside the panel does. Making the network case recover needs a cache-busting specifier.
const loadEventDetails = () =>
  lazy(() =>
    import('@/components/organisms/EventDetails').then((m) => ({ default: m.EventDetails })),
  )

/**
 * One class, at route `<event-path>`: its title, chips and facts, the ways to act on it, Register,
 * its pictures and its description.
 *
 * The header — Back and the title — is the mobile sheet's peek payload, and stays pinned above the
 * scrolling body. On the mobile map sheet, Register lives in a sticky bar pinned to the viewport
 * edge, via the live `--sy-sheet-top` mirror, so scrolling the description can never hide it
 * (#52). Elsewhere it renders inline in the panel order.
 */
export function EventView({
  id,
  basePath,
}: {
  /** The event's id, read from the route's event segment. */
  id: number
  /** The event's own route, so the views that open from it nest under it and Back returns here. */
  basePath: string
}) {
  const { standalone, hasMap } = useWidgetMode()
  // `t` off `useLocale` rather than a second `useTranslation` — the hook already holds
  // one for the default (`common`) namespace and returns it to avoid the duplicate.
  const { t, locale } = useLocale()
  const isWide = useIsWideWidget()
  const { collapsed } = useDrawerControl()

  const { data: event } = useSuspenseQuery(eventQuery(id, locale))
  // A reader redirected here by the post-event email confirmed the class DID take place (#164).
  // Only `confirmed` lands on an event page — `denied` goes to the region — so a stray `denied`
  // renders nothing here, while the hook still takes the parameter out of the URL.
  const { answer: feedback, dismiss: dismissFeedback } = usePostEventFeedback()
  // The component itself is the state. The boundary's reset swaps in a fresh `lazy`. This
  // holds it directly, rather than as a counter a memo keys off, so the rule — "a retry needs
  // a new lazy" — is the code itself, not something to reconstruct from a dep array. `useState`
  // calls a function initializer, and `lazy()` returns an object, so this reads once.
  const [EventDetails, setEventDetails] = useState(loadEventDetails)

  useFrameEventOnTop(event)

  // The snap-ladder bottom sheet is the one surface where in-flow content can scroll the CTA away,
  // so Register pins there and stays inline everywhere else — and never pins an empty bar, since an
  // inactive event renders no register slot. The width read is the WIDGET's (issue #107), not the
  // screen's, so it can never disagree with the drawer it is pinned inside.

  // `hasMap` gates it, so the bar never renders map-less, where the measured signal would fall
  // through to the viewport anyway (issue #107).
  const strings = useEventDisplay(event)
  // Inline beside a map, Register and the actions sit under the map instead (EventDetails). A
  // narrow inline page pins Register like the phone sheet, to the screen's bottom (`DrawerFooter`).
  const aside = useInlineAside() !== null
  const above = useInlineAbove() !== null
  const stickyRegister = !aside && hasMap && !isWide && hasRegisterSlot(event, strings.display)
  const onwardHref = parentOf(event.path)
  // A published class takes corrections from anyone who knows it (#147). It renders under a preview
  // too: a document session inerts every link it draws, while a translations session wants this one
  // live, so the translator can reach the screen its string is on. Out here, not in the lazy panel,
  // so it renders whether or not that chunk loads; beside the inline map it moves to the aside.
  const reportRow = aside ? null : (
    <div className="mx-gutter mb-10 flex min-h-14 items-center border-t border-divider">
      <ReportDetailsLink basePath={basePath} />
    </div>
  )

  return (
    <>
      {/* SEO — title, canonical, JSON-LD — is only meaningful for the crawlable standalone
          build. The embedded widget's host owns the document head. */}
      {standalone && <EventMetadata event={event} />}
      {/* Inline, the page heading names the class, so its way back sits above that heading and
          the panel draws no header of its own. */}
      {above ? <NavRow /> : <EventHeader nav={<NavRow />} title={event.title} />}
      {/* The body slot's own spacer clears the pinned bar's CONTENT, at the footer's published
          height. Clearing the SCROLL is this body's, and only this body's: focus would otherwise
          park a field behind the bar (#326). The sheet's own padding already ends the body where
          the visible sheet ends, so the footer's height is all it needs. */}
      <DrawerBody fitSheet className={stickyRegister ? STICKY_FOOTER_CLEARANCE : undefined}>
        {/* The details are a lazy chunk, so they can fail on their own — a dropped connection, or
            a host CSP blocking it — after the event itself resolved. Keeping that local means the
            title, Back and the sticky Register CTA survive: the event stays bookable even when its
            description is not there (issue #89). */}
        <ResetErrorBoundary
          FallbackComponent={ErrorPanel}
          onReset={() => setEventDetails(loadEventDetails())}
        >
          {/* The page's shape while its code arrives, marked loading so the phone sheet holds
              still until it has (`useFitSnap`). */}
          <Suspense fallback={<SkeletonBody body="class" cta={!stickyRegister && !aside} />}>
            <EventDetails
              basePath={basePath}
              event={event}
              registerInline={!stickyRegister}
              strings={strings}
            >
              {/* Passed as the panel's slot, so it lands immediately above Register, which lives
                  inside EventDetails when inline — the acknowledgement belongs beside the action
                  it wants taken. Its onward rung is built from `event.path`, never the CMS-supplied
                  `event.region.webPath`, which would need `safePath` first; no parent, no link. */}
              {feedback === 'confirmed' && (
                <Alert
                  closeLabel={t('common.chrome.close')}
                  color="primary"
                  description={
                    <>
                      {t('event.feedback.confirmed_body')}
                      {onwardHref && (
                        <Link className="mt-1 block underline" href={onwardHref}>
                          {t('common.chrome.see_nearby')}
                        </Link>
                      )}
                    </>
                  }
                  icon={<Check size={18} />}
                  role="status"
                  size="sm"
                  title={t('event.feedback.confirmed_title')}
                  onClose={dismissFeedback}
                />
              )}
            </EventDetails>
          </Suspense>
        </ResetErrorBoundary>
        {reportRow}
      </DrawerBody>
      {stickyRegister && (
        <DrawerFooter
          sticky
          className={`px-gutter py-3 transition-transform ${collapsed ? 'translate-y-full opacity-0' : ''}`}
        >
          {/* Only Register pins: the action row stays in the panel, after the facts. */}
          <EventRegisterBar basePath={basePath} event={event} strings={strings} />
        </DrawerFooter>
      )}
    </>
  )
}
