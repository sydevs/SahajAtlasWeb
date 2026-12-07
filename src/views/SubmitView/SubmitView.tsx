import type { OpenedListing, PickedPlace, ScheduleFields } from '@/lib/event-submission'
import type { Event, Region } from '@/types'

import { useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef } from 'react'
import { useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'

import { useFeedHints } from './use-feed-hints'
import { usePickedPlaceOnMap } from './use-picked-place'
import { usePossibleDuplicates } from './use-possible-duplicates'

import { type SubmitEntry, submitPanelTitleKey } from '@/lib/shape'
import { useDrawerMode } from '@/components/atoms/Drawer'
import { EventSubmissionForm } from '@/components/organisms/EventSubmissionForm'
import { regionQuery } from '@/config/api'
import { useListingDraft } from '@/config/store'
import { useLocale } from '@/hooks/use-locale'
import {
  draftPreviewSchedule,
  draftToPatch,
  nearestTimeZone,
  openListing,
  previewEvent,
  searchProximity,
} from '@/lib/event-submission'
import { buildReportContext } from '@/lib/report'
import { viewerTimeZone } from '@/lib/time'
import { NavHeader } from '@/views/nav'
import { useDrawerControl, useEventFromPath } from '@/views/shared'

/**
 * The add-a-class and correction flows (#147), at `<region-path>/add`, `/add` and
 * `<event-path>/correct`: one panel, with the page it opened over still showing behind it.
 *
 * Over a map — the expanded map, or the standalone page — DrawerStack renders this in a sheet of
 * its own, docked at the bottom right on a wide widget, rising from the bottom on a narrow one,
 * while the base sheet keeps the page. The inline column has no sheet to keep, so there this is
 * the column's view, in the page's place.
 */

/** What a flow opened on: the route's own draft, and whatever place or class it opened over. */
type FlowTarget = {
  key: string
  path: string
  event?: Event
  region?: Region
  open: () => OpenedListing
}

function AddFlow({ entry }: { entry: Extract<SubmitEntry, { kind: 'add' }> }) {
  const { locale, languageCode } = useLocale()
  // Only for where the address search starts: a miss costs the flow nothing.
  const { data: region } = useQuery({
    ...regionQuery(entry.regionSlug ?? '', locale),
    enabled: entry.regionSlug !== null,
  })

  return (
    <Flow
      target={{
        key: `add:${entry.path}`,
        path: entry.path,
        region,
        // Held in the language the visitor is reading, which most classes share with their visitors.
        open: () => openListing({ timeZone: viewerTimeZone(), languages: [languageCode] }),
      }}
    />
  )
}

function CorrectionFlow({ entry }: { entry: Extract<SubmitEntry, { kind: 'correct' }> }) {
  const { data: event } = useEventFromPath(entry.eventPath)

  return (
    <Flow
      target={{
        key: `correct:${event.id}`,
        path: entry.path,
        event,
        open: () => openListing({ event }),
      }}
    />
  )
}

/**
 * The route's draft, started when the flow opens. A sent draft starts over only when the flow is
 * reopened — a new history entry — never when the panel remounts, as it does crossing the
 * breakpoint.
 */
function useListingSession(target: FlowTarget) {
  const session = useListingDraft(
    useShallow((state) => ({
      key: state.key,
      draft: state.draft,
      sender: state.sender,
      base: state.base,
      step: state.step,
      reviewed: state.reviewed,
      intent: state.intent,
      report: state.report,
      distinct: state.distinct,
      sent: state.sent,
    })),
  )
  const { key: entry } = useLocation()

  // Keyed on the route alone: the target object is rebuilt every render.
  const open = useRef(target.open)

  open.current = target.open

  useLayoutEffect(() => {
    const current = useListingDraft.getState()

    if (current.key === target.key && (!current.sent || current.entry === entry)) return

    current.start({ key: target.key, entry }, open.current())
  }, [target.key, entry])

  return session.key === target.key ? session : null
}

function Flow({ target }: { target: FlowTarget }) {
  const session = useListingSession(target)
  const { dismiss } = useDrawerControl()
  const { locale } = useLocale()
  const location = useLocation()
  const hints = useFeedHints()
  const timeZoneFor = useCallback(
    (place: PickedPlace) => nearestTimeZone(place, hints.points),
    [hints.points],
  )
  const { event } = target

  // Typing re-renders the form at once and lets the listing's words catch up.
  const draft = useDeferredValue(session?.draft ?? null)
  const base = session?.base ?? null
  const basePatch = useMemo(() => (base ? draftToPatch(base) : undefined), [base])
  // The schedule preview, rebuilt only when a field it reads changes.
  const scheduleFields: ScheduleFields | null = draft && {
    firstDate: draft.firstDate,
    startTime: draft.startTime,
    endTime: draft.endTime,
    repeats: draft.repeats,
    weekdays: draft.weekdays,
    interval: draft.interval,
    monthlyBy: draft.monthlyBy,
    endsOn: draft.endsOn,
    endDate: draft.endDate,
    timeZone: draft.timeZone,
  }
  const scheduleKey = JSON.stringify(scheduleFields)
  const schedule = useMemo(
    () => (scheduleFields ? draftPreviewSchedule(scheduleFields) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the fields' values: the draft object is new on every keystroke
    [scheduleKey],
  )

  // Only a new class: a correction's page already shows the class it corrects.
  usePickedPlaceOnMap(event ? null : draft)
  // Only a new in-person class can duplicate a listed one: an online class meets nowhere, and a
  // correction already names the class it corrects. Read on Check alone, where the answer shows:
  // every earlier step would otherwise walk the whole feed again for a result nothing reads.
  const duplicates = usePossibleDuplicates(
    !event && session?.step === 'review' && draft?.eventType === 'offline' ? draft.address : null,
    schedule,
  )
  const listing = useMemo(
    () =>
      draft
        ? previewEvent(draft, {
            path: target.path,
            title: draft.title.trim() || event?.title || '',
            base: event && base ? { event, draft: base, patch: basePatch } : undefined,
            schedule,
          })
        : null,
    [draft, base, basePatch, schedule, event, target.path],
  )

  if (!session?.draft || !listing) return null

  const { update, setSender, setStep, answer, setReport, markDistinct, markSent } =
    useListingDraft.getState()

  return (
    <EventSubmissionForm
      context={buildReportContext({ path: location.pathname, locale })}
      correction={event && session.base ? { event, baseDraft: session.base } : undefined}
      distinct={session.distinct}
      draft={session.draft}
      duplicates={duplicates}
      intent={session.intent}
      languageOptions={hints.languages}
      listing={listing}
      proximity={searchProximity(target.region?.center)}
      report={session.report}
      reviewed={session.reviewed}
      sender={session.sender}
      sent={session.sent}
      step={session.step}
      timeZoneFor={timeZoneFor}
      onAnswer={answer}
      onChange={update}
      onClose={dismiss}
      onDistinct={markDistinct}
      onReport={setReport}
      onSender={setSender}
      onSent={markSent}
      onStep={setStep}
    />
  )
}

/** The flow's panel: its title with the X that closes it back onto the page, then the steps. */
export function SubmitView({ entry }: { entry: SubmitEntry }) {
  const { t } = useTranslation()
  // A correction's session only: a stale add-a-class session never titles this panel.
  const step = useListingDraft((state) =>
    state.key?.startsWith('correct:') && !state.sent ? state.step : null,
  )

  // Inline the flow takes the page's place in the column, so it goes back to the page like every
  // inline view, rather than closing over it.
  const inline = useDrawerMode() === 'inline'

  return (
    <>
      <NavHeader close={!inline} title={t(submitPanelTitleKey(entry.kind, step))} />
      {entry.kind === 'correct' ? <CorrectionFlow entry={entry} /> : <AddFlow entry={entry} />}
    </>
  )
}
