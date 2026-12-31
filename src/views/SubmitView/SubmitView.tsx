import type { OpenedListing } from '@/lib/event-submission'
import type { Event, Region } from '@/types'

import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { type SubmitEntry, submitPanelTitleKey } from '@/lib/shape'
import { useDrawerMode } from '@/components/atoms/Drawer'
import { EventSubmissionForm } from '@/components/organisms/EventSubmissionForm'
import { regionQuery } from '@/config/api'
import { useListingDraft } from '@/config/store'
import { useLocale } from '@/hooks/use-locale'
import { useServedLocale } from '@/hooks/use-served-locale'
import { openListing } from '@/lib/event-submission'
import { viewerTimeZone } from '@/lib/time'
import { NavHeader } from '@/views/nav'
import { useDrawerControl, useEventFromPath } from '@/views/shared'

/**
 * The add-a-class and correction flows (#147), at `<region-path>/add`, `/add` and
 * `<event-path>/correct`: one panel, with the page it opened over still showing behind it. Over a
 * map, DrawerStack renders this in a sheet of its own while the base sheet keeps the page; the
 * inline column has no sheet to keep, so there this is the column's view, in the page's place.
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
  const { languageCode } = useLocale()
  const locale = useServedLocale()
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
 * Starts the route's session when the flow opens, and says once the store holds it. A sent draft
 * starts over only when the flow is reopened — a new history entry — never when the panel
 * remounts, as it does crossing the breakpoint.
 */
function useListingSession(target: FlowTarget) {
  const key = useListingDraft((state) => state.key)
  const { key: entry } = useLocation()

  // Keyed on the route alone: the target object is rebuilt every render.
  const open = useRef(target.open)

  open.current = target.open

  useLayoutEffect(() => {
    const current = useListingDraft.getState()

    if (current.key === target.key && (!current.sent || current.entry === entry)) return

    current.start({ key: target.key, entry }, open.current())
  }, [target.key, entry])

  return key === target.key
}

function Flow({ target }: { target: FlowTarget }) {
  const started = useListingSession(target)
  const { dismiss } = useDrawerControl()

  // Until then the store may still hold another route's draft.
  if (!started) return null

  return (
    <EventSubmissionForm
      event={target.event}
      path={target.path}
      region={target.region}
      onClose={dismiss}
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
