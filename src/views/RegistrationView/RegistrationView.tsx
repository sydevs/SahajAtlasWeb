import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/atoms/Alert'
import { DrawerBody, DrawerFooter, STICKY_FOOTER_CLEARANCE } from '@/components/atoms/Drawer'
import { EventSummary, FallbackPanel } from '@/components/molecules'
import { EventRegisterBar } from '@/components/organisms/EventDetails/EventRegister'
import { RegistrationForm } from '@/components/organisms/RegistrationForm'
import { useIsWideWidget } from '@/config/responsive'
import { useWidgetMode } from '@/config/mode'
import { useEventDisplay } from '@/hooks/use-event-display'
import { usePlacedEvent } from '@/hooks/use-placed-event'
import { useShareUrl } from '@/hooks/use-share-url'
import { enabledQuestions, eventTimeZone, isOnline, isUnverified } from '@/lib/shape'
import { NavHeader } from '@/views/nav'
import { useEventFromPath, useFrameEventOnTop } from '@/views/shared'

// The registration form for an event, at route `<event-path>/register`. The event's Register
// CTA reaches this view, and the route is deep-linkable, so the resolver gates it. A closed,
// ended, full, or inactive event renders its state message, never an operative form. An
// external-mode event renders the link-out CTA, never the native form. The CMS enforces the
// same four refusals server-side (SahajCloud#601: `POST /register` answers 409 with a
// machine-readable `code`). So this gate is now the fast path, not the only one. A submission
// that races the state change is still refused, and RegistrationForm maps the code back to the
// same copy this renders.
export function RegistrationView({
  eventPath,
  initialSubmitted,
}: {
  eventPath: string
  /** Preview-only: start the native form on its confirmation screen (see stories). */
  initialSubmitted?: boolean
}) {
  const { t } = useTranslation()
  const [submitted, setSubmitted] = useState(Boolean(initialSubmitted))
  // The footer the form's Register bar renders into, a sibling of the body so it stays on screen
  // while the fields scroll. On a phone sheet it pins to the viewport edge, as EventView's does.
  const [registerSlot, setRegisterSlot] = useState<HTMLDivElement | null>(null)
  const { hasMap } = useWidgetMode()
  const isWide = useIsWideWidget()
  const pinned = hasMap && !isWide

  const { data: fetched } = useEventFromPath(eventPath)
  const event = usePlacedEvent(fetched)
  const strings = useEventDisplay(event)
  const { display, blockedMessage, surfaces } = strings
  // One answer serves both surfaces the confirmation screen puts a URL on — the calendar
  // entry and the invite-a-friend block — so they cannot word the same event two ways. This is
  // `undefined` where there is no honest link (issue #115). Both then degrade, rather than
  // carry the host page's address.
  const eventUrl = useShareUrl(event.webUrl, event.path)

  // The class as read, so the tree's arrival does not frame it a second time.
  useFrameEventOnTop(fetched)

  const open = display.registration === 'open'
  // Registration for an external event never happens on Atlas — a deep link
  // here gets the same link-out CTA (or closed state) as the event panel.
  const external = event.registrationMode === 'external'

  // Selectable starting dates roll past finished occurrences exactly like the
  // resolver's `next` (data cached pre-session would otherwise preselect a
  // session that already ended), falling back to the resolved next occurrence
  // when the precomputed list is empty. Courses bind to the FULL run — locked
  // to the first session.
  const nextMillis = display.next?.toMillis() ?? Number.POSITIVE_INFINITY
  let futureDates = (event.schedule?.upcomingDates ?? []).filter(
    (date) => date.getTime() >= nextMillis,
  )

  if (futureDates.length === 0 && display.next) futureDates = [display.next.toJSDate()]

  const selectableDates = display.kind === 'course' ? futureDates.slice(0, 1) : futureDates

  // Calendar-export inputs for the confirmation screen (issue #105). This is built HERE
  // because this view holds the FULL event doc. `getEventDoc` selects the whole `schedule`
  // group, so it carries the exclusions, untilDate, monthDay, and weekdayOfMonth that the
  // trimmed feed deliberately omits. A feed event would silently export a series missing its
  // cancelled sessions and its end date.
  //
  // The page's where line is the class page's full address, so the calendar entry names the place
  // the way the panel does, in a form a maps app resolves — but only for a PHYSICAL event.
  // Online, that line reads "hosted from <somewhere>", which is where the class originates,
  // not anywhere the viewer goes. As a calendar LOCATION it would send them to a city they
  // have no business in. The event's own page carries the join link in its description
  // instead — Atlas never holds that link itself, because the CMS delivers it after
  // registration.
  const formShowing = open && !external && !submitted

  const calendarExport = event.schedule
    ? {
        id: event.id,
        title: event.title,
        // The FILTERED dates, so the export cannot anchor on a session that has already
        // finished — the same guard the date picker above needed, and the one thing
        // `lib/ics.ts` cannot re-derive on its own.
        schedule: { ...event.schedule, upcomingDates: futureDates },
        location: isOnline(event) ? undefined : surfaces.page.where,
        // The SAME resolution the share block uses, so the two cannot disagree about what
        // this event's link is. `webUrl` is `SafeUrlSchema` (`.nullish().catch(null)`), so
        // passing it raw would leave the exported event with no link back for exactly the
        // events whose CMS url is missing or non-http, while the share block still had one.
        // `lib/ics.ts` takes `url` as nullish and simply omits the `URL:` line, which is the
        // right outcome when there is no honest link to put in the calendar entry.
        url: eventUrl,
        // The address SahajCloud minted for this class, never one composed here:
        // it carries a signed token (`lib/ics.ts`). Null for a class whose feed
        // address did not come back, which renders the download row alone.
        calendarFeedUrl: event.calendarFeedUrl,
      }
    : undefined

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
        <EventSummary
          boxed
          hideSubtext
          className="form-column mb-4"
          event={event}
          strings={strings}
        />

        {open && !external ? (
          <RegistrationForm
            calendar={calendarExport}
            eventId={event.id}
            eventTitle={event.title}
            eventUrl={eventUrl}
            hasMailingList={event.offersMailingList === true}
            initialSubmitted={initialSubmitted}
            isOnline={isOnline(event)}
            questions={enabledQuestions(event)}
            recurrenceType={event.schedule?.recurrenceType}
            registerSlot={registerSlot}
            timeZone={eventTimeZone(event)}
            upcomingDates={selectableDates}
            onSubmitted={() => setSubmitted(true)}
          />
        ) : external && !blockedMessage ? (
          // Only when the external event is actually registerable — a terminal
          // (inactive / ended / closed) external event has a `blockedMessage` and no
          // register slot, so it falls through to the state message below rather than
          // rendering an empty EventRegisterBar (issue #52).
          <div className="form-column py-4">
            <EventRegisterBar basePath={eventPath} event={event} strings={strings} />
          </div>
        ) : (
          // Full, ended, or registration closed. The class is real, it just cannot be
          // joined from here. That is the same shape as every other screen with nothing to
          // act on, so it renders through the shared panel, instead of as two bare
          // paragraphs: the reason in the neutral register, then ONE next step.
          //
          // Which step matters is the point. A person can still let someone into a full class
          // where no button of ours can, so the organiser's number leads whenever the event
          // carries one. `visibleActions` swaps in the recovery ladder — "see events in
          // <region>" — only when there is nobody to call. The old `contactHelper` line said
          // "contact the host to join" in words. The CTA says the same thing as something to
          // press, so rendering both would say it twice.
          <FallbackPanel
            align="start"
            contact={
              event.contactPhone
                ? { phone: event.contactPhone, name: event.contactName }
                : undefined
            }
            kind="unavailable"
            // `useEventDisplay` owns the status→copy table and its tests. This row's own
            // sentence is only the generic behind it.
            message={blockedMessage ?? undefined}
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
            size="sm"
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
