/**
 * The post-event feedback answer, as it arrives on the host page's own URL (#164): SahajCloud asks
 * a registrant of an unverified event by email whether the class took place (sydevs/SahajCloud#626),
 * records the vote, then 302s them to the event's own page or its REGION page with the answer on it.
 *
 * ⚠ **The parameter is on the HOST's real query string, not inside `?atlas=`, and that is why it
 * cannot be read with `useSearchParams`.** The router describes only the route it owns — the value
 * of `?atlas=`, or in path mode the pathname plus the query nested inside it
 * (`routeFromPathname`) — so its `location.search` never holds this one. It is read off
 * `window.location` at the call site, exactly as `pageLocaleOverride` is and for the same reason.
 */

import { searchWithout } from './query'

/**
 * ⚠ **The widget does not own this name the way it owns `atlas`.** That one it writes; this one it
 * only ever reads and then removes. Spelled once so the reader and the remover cannot drift — a
 * drift is silent in both directions: a banner that never shows, or a parameter riding along in
 * every link the visitor copies afterwards.
 */
const FEEDBACK_PARAM = 'feedback'

/**
 * The two answers the follow-up email can produce.
 *
 * Kept as a closed list rather than a free string because the value decides which copy renders,
 * and a third spelling arriving from anywhere should read as "no answer" rather than as one of
 * these — see `feedbackAnswer`.
 */
const FEEDBACK_ANSWERS = ['confirmed', 'denied'] as const

export type FeedbackAnswer = (typeof FEEDBACK_ANSWERS)[number]

/**
 * The answer the page URL carries, if it names one we actually render.
 *
 * ⚠ **Resolvable, not merely present.** `?feedback=maybe` is not an answer, and treating any
 * value as one would render a banner with no copy behind it. Matching is case-insensitive because
 * a mail client or a link-tracker that normalises the query should not silently drop the
 * acknowledgement.
 *
 * Never throws: a malformed query string belongs to a page we do not own, and an unreadable one is
 * not worth taking the host's scripts down for.
 */
export function feedbackAnswer(search: string | null | undefined): FeedbackAnswer | undefined {
  try {
    const raw = new URLSearchParams(search ?? '').get(FEEDBACK_PARAM)?.trim().toLowerCase()

    return FEEDBACK_ANSWERS.find((answer) => answer === raw)
  } catch {
    return undefined
  }
}

/**
 * Take the answer back out of the host's URL, once it has been read.
 *
 *  - **`replaceState`, not push.** Consuming a parameter is not a navigation, and a pushed entry
 *    would put the answer back on Back.
 *  - **`history.state` is passed through verbatim**, which keeps the atlas history's `__sy_atlas`
 *    slice — the entry key and depth that `rememberCamera` and the drawer's dismissal read.
 *    Dropping it would make the next X climb to the structural parent instead of going back.
 *  - **It does not go through `AtlasRouter`**, which mints a route entry per write. This is safe
 *    precisely because `?atlas=` is untouched, the only parameter the history re-reads.
 */
export function clearFeedback(win: Window = window): void {
  try {
    const url = new URL(win.location.href)
    const search = searchWithout(url.search, FEEDBACK_PARAM)

    if (search === url.search) return

    url.search = search

    win.history.replaceState(win.history.state, '', url.toString())
  } catch {
    // A page URL that will not parse, or a document that refuses replaceState, keeps the
    // parameter for this session and simply does not clean it up — the same posture the atlas
    // history takes on a refused write. The banner has already rendered, which is the part that
    // matters to the reader.
  }
}
