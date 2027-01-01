/**
 * Attest that this embed booted, and tell SahajCloud what it found (#153).
 *
 * Two halves of one statement: the marker (`./marker.ts`) is what a *server-side* verifier reads
 * off the rendered page, the report (`./body.ts`) is what the widget says about itself. SahajCloud
 * trusts them differently — reports nominate a mount, the render decides — so the routing published
 * here is the shape the router actually uses.
 *
 * **Separate from `Widget.tsx` because it has to be assertable.** A `.catch` that was never attached
 * looks exactly like one that was to every pure test of the pieces, and importing `Widget.tsx` would
 * drag mapbox-gl, vaul and every eager view into the node lane (`views/nav-names.ts` argues it too).
 */
import type { EmbedFacts } from './body'

import { embedReport, pageIdentity } from './body'
import { clearReadiness, publishReadiness } from './marker'

import api from '@/config/api'
import { errorMessage, reportIntegrationWarning } from '@/lib/report'

/**
 * Whether this page load has already filed its report. **`releaseAnnouncement` does NOT reset it
 * once sent** — a re-mounted widget has nothing new to tell — but a report released before it was
 * sent was never filed, so that one gives the flag back. ⚠ Lifting this is *safe* but a decision:
 * a host SPA across routes would file a mount per route and exhaust the client's 50-mount cap.
 */
let reported = false

/**
 * How long the report may wait for an idle moment.
 *
 * Tuning, not a correctness bound: a release during the wait cancels the send (`waiting`, below),
 * so the deadline need not stay under `TEARDOWN_GRACE_MS` (`lib/ownership.ts`) for the POST to go
 * out authenticated.
 */
const IDLE_DEADLINE_MS = 500

/**
 * The report waiting for its idle moment. Release nulls `atlasAuth.apiKey`, so a send that outlived
 * its owner would go out *unauthenticated* or under a replacement's key — the server refuses the
 * first, and the catch below then blames the host's allowed-domains list on their console for our
 * race. So a send that has not started is cancelled and the flag given back.
 */
let waiting: AbortController | null = null

/**
 * Wait for the host's page to be idle, for at most {@link IDLE_DEADLINE_MS}: the report has no
 * deadline while `clients/me`, `geojson` and `regions` do, so it yields as the loader already does
 * (`src/loader/index.ts`). **The timer is not a fallback for a missing API — it runs on both
 * paths**: a host that *patched* `requestIdleCallback` to throw or never call back strands this.
 */
const whenIdle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, IDLE_DEADLINE_MS)

    try {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => resolve(), { timeout: IDLE_DEADLINE_MS })
      }
    } catch {
      // The timer above still resolves. A host's broken shim does not get to strand us.
    }
  })

/**
 * Publish the marker and send the report — **once per page**, on the first call that means it.
 *
 * **Resolves whatever happens.** It runs in a page we do not own, and an unhandled rejection there
 * is the host's bug report, not ours. The returned promise exists so a test can wait for the send.
 *
 * A refusal is still worth saying out loud, because both name something a person has to fix: **403**
 * is an origin outside a non-empty `allowedDomains` (an empty list allows every origin), **429** is
 * the 50-mount cap. The message says the widget is unaffected; without that it reads as broken.
 *
 * Sent on **every** page load, not only when the fingerprint changed: that gate (#149) made
 * `lastSeen` useless as a liveness signal, and the server suppresses an unchanged report anyway.
 */
export async function announceEmbed(facts: EmbedFacts): Promise<void> {
  const { routing, observed, locale } = facts

  // Published on EVERY mount, unlike the report below. It is one idempotent `setAttribute`, and an
  // element that was re-added after a teardown — or after an error boundary cleared the marker and
  // then recovered — is a working embed again and has to say so. Only where a loader measured the
  // page: a marker asserting an embed nobody measured is the theatre it exists to prevent.
  if (observed)
    publishReadiness({
      routing,
      topLevel: observed.topLevel,
      urlWritable: observed.urlWritable,
      locale,
      ...pageIdentity(facts),
    })

  if (reported) return

  const report = embedReport(facts)

  if (!report) return

  reported = true

  const send = new AbortController()

  waiting = send

  // Everything from here is inside the try, including the wait: this function is called as
  // `void announceEmbed(...)`, so anything that rejects becomes an unhandled rejection in a page
  // we do not own — a host's bug report for a diagnostic of ours.
  try {
    await whenIdle()

    if (send.signal.aborted) return

    waiting = null
    await api.reportEmbed(report)
  } catch (error) {
    reportIntegrationWarning(
      `could not record this embed with SahajCloud — ${errorMessage(error) ?? 'the request failed'}` +
        ` (mount: ${report.origin}${report.pathname}). The widget itself is unaffected.`,
    )
  }
}

/**
 * Take the marker down when the widget stops vouching for itself.
 *
 * Paired with `Widget.tsx`'s `releaseOwnership`, so a marker cannot outlive the widget it attests
 * to on a host SPA that unmounted it. **A filed report's flag is not reset** — see it for why
 * re-filing a stale mount is worse than not re-filing at all. A report still waiting to be sent is
 * cancelled instead, and its flag given back (`waiting`).
 */
export function releaseAnnouncement(): void {
  clearReadiness()

  if (waiting) {
    waiting.abort()
    waiting = null
    reported = false
  }
}

/** Reset the once-per-page-load report flag. Test seam — nothing in the app calls it. */
export function resetReportedForTest(): void {
  reported = false
  waiting = null
}
