import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/atoms/Alert'
import { DrawerBody, DrawerFooter, STICKY_FOOTER_CLEARANCE } from '@/components/atoms/Drawer'
import { EventCard } from '@/components/molecules'
import { FallbackAlert } from '@/components/organisms'
import { EventRegisterBar } from '@/components/organisms/EventDetails/EventRegister'
import { RegistrationForm } from '@/components/organisms/RegistrationForm'
import { useIsWideWidget } from '@/config/responsive'
import { useWidgetMode } from '@/config/mode'
import { useEventDisplay } from '@/hooks/use-event-display'
import { isUnverified } from '@/lib/shape'
import { NavHeader } from '@/views/nav'
import { useEventFromPath, useFrameEventOnTop } from '@/views/shared'

/**
 * The registration form for an event, at route `<event-path>/register`: the event summary card over
 * the form, or the link-out CTA for an externally-registered event, then the post-submit
 * confirmation.
 *
 * The event's Register CTA reaches this view, and the route is deep-linkable, so the resolver
 * gates it. A closed, ended, full, or inactive event renders its state message, never an
 * operative form. The CMS enforces the same four refusals server-side (SahajCloud#601: `POST
 * /register` answers 409 with a machine-readable `code`), so this gate is the fast path, not the
 * only one. RegistrationForm maps the code back to the same copy this renders.
 */
export function RegistrationView({
  eventPath,
}: {
  /** The route of the event being registered for, the route minus its `/register` segment. */
  eventPath: string
}) {
  const { t } = useTranslation()
  const [submitted, setSubmitted] = useState(false)
  // The footer the form's Register bar renders into, a sibling of the body so it stays on screen
  // while the fields scroll. On a phone sheet it pins to the viewport edge, as EventView's does.
  const [registerSlot, setRegisterSlot] = useState<HTMLDivElement | null>(null)
  const { hasMap } = useWidgetMode()
  const isWide = useIsWideWidget()
  const pinned = hasMap && !isWide

  const { data: event } = useEventFromPath(eventPath)
  const { display, blockedMessage } = useEventDisplay(event)

  useFrameEventOnTop(event)

  const open = display.registration === 'open'
  // Registration for an external event never happens on Atlas — a deep link
  // here gets the same link-out CTA (or closed state) as the event panel.
  const external = event.registrationMode === 'external'

  const formShowing = open && !external && !submitted

  return (
    <>
      <NavHeader
        subtitle={submitted ? undefined : t('registration.form.reassurance')}
        title={submitted ? t('registration.form.confirmed_title') : t('registration.form.title')}
      />
      {/* The body slot's own spacer clears the pinned bar's content; focus needs the clearance. */}
      <DrawerBody
        className={`px-gutter py-4 ${formShowing && pinned ? STICKY_FOOTER_CLEARANCE : ''}`}
      >
        {/* The class's summary leads every state and stays put when the form gives way to the
            confirmation. Without its muted lines: the form asks which date, and the
            confirmation names the one chosen, which may not be the next. */}
        <EventCard boxed className="form-column mb-4" event={event} />

        {open && !external ? (
          <RegistrationForm
            event={event}
            registerSlot={registerSlot}
            onSubmitted={() => setSubmitted(true)}
          />
        ) : external && !blockedMessage ? (
          // Only when the external event is actually registerable — a terminal
          // (inactive / ended / closed) external event has a `blockedMessage` and no
          // register slot, so it falls through to the state message below rather than
          // rendering an empty EventRegisterBar (issue #52).
          <div className="form-column py-4">
            <EventRegisterBar basePath={eventPath} event={event} />
          </div>
        ) : (
          // Full, ended, or registration closed: the class is real, it just cannot be joined from
          // here — the same shape as every other screen with nothing to act on, so it renders
          // through the shared panel, the reason in the neutral register then ONE next step. A
          // person can still let someone into a full class, so the organiser's number leads.
          <FallbackAlert
            kind="unavailable"
            // `useEventDisplay` owns the status→copy table and its tests. This row's own
            // sentence is only the generic behind it.
            message={blockedMessage ?? undefined}
            offer={
              event.contactPhone
                ? { kind: 'contact', phone: event.contactPhone, name: event.contactName }
                : undefined
            }
          />
        )}

        {/* This route is deep-linkable, so a registrant can arrive without ever seeing the
            event panel's own copy. Outside the branch above, since the stage does not
            depend on whether registration is open. */}
        {isUnverified(event) && (
          <Alert
            className="form-column mt-4"
            color="contrast"
            description={t('event.display.unverified_note')}
            title={t('event.display.unverified_title')}
          />
        )}
      </DrawerBody>
      {formShowing && (
        <DrawerFooter className="px-gutter pt-3" sticky={pinned}>
          <div ref={setRegisterSlot} className="form-column" />
        </DrawerFooter>
      )}
    </>
  )
}
