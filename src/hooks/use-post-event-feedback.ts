import { useCallback, useEffect, useState } from 'react'

import { clearFeedback, feedbackAnswer, type FeedbackAnswer } from '@/lib/shape'

/** This is the answer to acknowledge, and the way to put it away. It is `undefined` once there is nothing to show. */
export type PostEventFeedback = {
  answer: FeedbackAnswer | undefined
  dismiss: () => void
}

/**
 * The post-event feedback answer this page was opened with (#164): read once, out of the URL, and
 * dismissable. The reader arrives from a follow-up email through a SahajCloud redirect carrying
 * `?feedback=`, and this is the whole wiring — read it, hand it to the view that renders the
 * acknowledgement, remove it, and let the reader close it.
 *
 * **This is not a generic `useQueryParam`, and the difference is the whole module.** `?feedback=`
 * sits on the host page's real query string, where a generic reader would take the ROUTER's params,
 * which describe only the route the widget owns. It also reads once and then removes the value
 * rather than observing it, and it carries dismissal state (`lib/shape/feedback-param.ts`).
 */
export function usePostEventFeedback(): PostEventFeedback {
  // **Read in a `useState` initializer, not an effect**, so a COLD load works: the answer must be
  // known during the very first render, or the banner arrives one commit late and could race the
  // removal below. `undefined` where there is no window at all — the node lane, and any SSR render,
  // where `renderToStaticMarkup` runs initializers but no effects — so a view shows no banner.
  const [answer, setAnswer] = useState<FeedbackAnswer | undefined>(() =>
    typeof window === 'undefined' ? undefined : feedbackAnswer(window.location.search),
  )

  // Removed in an effect, so every read completes before the URL changes: both views can be mounted
  // at once, an event route rendering its region as an ancestor in the drawer stack, and React runs
  // every render before any effect, so both see the same answer whichever order they mount in. The
  // removal is idempotent, so the second call is a no-op rather than a conflict.
  useEffect(() => {
    if (answer) clearFeedback()
  }, [answer])

  // ⚠ Dismissal is per-view, deliberately: each view calls this hook and holds its own state, so
  // closing the acknowledgement on an event does not close it on the region drawer underneath.
  // They are two banners on two screens, and only one of them is ever on top.
  const dismiss = useCallback(() => setAnswer(undefined), [])

  return { answer, dismiss }
}
