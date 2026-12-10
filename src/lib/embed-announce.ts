/**
 * Attest that this embed booted, and tell SahajCloud what it found (#153).
 *
 * Two halves of one statement, so they live together: the marker
 * (`./readiness.ts`) is what a *server-side* verifier reads off the rendered page, and the report
 * is what the widget says about itself. SahajCloud trusts them differently on purpose — reports
 * nominate a mount, the render decides — which is why the routing published here is the shape the
 * router actually uses rather than the shape the report carries.
 *
 * **Separate from `Widget.tsx` because it has to be assertable.** The one thing this module
 * guarantees is that a refusal from the endpoint reaches the console instead of the host's page,
 * and that guarantee lives entirely in the wiring — a `.catch` that was never attached looks
 * exactly like one that was, to every pure test of the pieces. Importing `Widget.tsx` to exercise
 * it would drag mapbox-gl, vaul and every eager view into the node lane, the same argument
 * `views/nav-names.ts` makes.
 *
 * `Widget.tsx` still owns *when* this runs — once, after a real mount, released with page-global
 * ownership. Calling it early is the failure this whole mechanism exists to prevent.
 */
import type { RoutingMode } from '@/loader/config'
import type { EmbedFingerprint } from '@/loader/detect'

import { currentMount } from './mount'
import { homeRouteFor } from './shape/routing'
import { clearReadiness, publishReadiness } from './readiness'
import { errorMessage, reportIntegrationWarning } from './report'

import api from '@/config/api'

/**
 * Whether this page load has already filed its report.
 *
 * It lives here rather than in `Widget.tsx` because "one POST per page load" is a wiring guarantee
 * like the `.catch` below, and `Widget.tsx` has no spec that could hold it — a duplicate send is
 * precisely the regression no gate would see.
 *
 * **`releaseAnnouncement` deliberately does NOT reset it once the report has gone**, which is the
 * difference between this and the marker. One report per page load: a widget re-mounted after a
 * teardown has nothing new to tell the server, and the endpoint would suppress the repeat anyway.
 * A report released before it was sent was never filed, so that one gives the flag back.
 *
 * ⚠ Lifting this is now *safe* but still a decision, not a tidy-up. The mount is read fresh at
 * every send (`currentMount`), so a re-mount would file the page it is actually on rather than —
 * as it did when the report was composed by the loader and carried — the page the widget first
 * loaded on. What lifting it would change is volume: a host SPA carrying the widget across routes
 * would file a mount per route, and the client's 50-mount cap is the thing that runs out.
 */
let reported = false

/**
 * Who this page is to SahajCloud beyond its address (sydevs/SahajAtlasWeb#667): the prefix its
 * path router uses, and the home view its script names. SahajCloud reads the page's canonical
 * pages from them, so each says `null` rather than something SahajCloud would refuse.
 *
 * ⚠ **Shaped to SahajCloud's own patterns**, because the report endpoint refuses a whole report
 * over one malformed key: a base is a plain path with no trailing slash (`''` at the root), and a
 * home is a route to a place, with no query. A home its patterns refuse — the world list, or one
 * carrying a query — is sent as `null`, which is what the bare page then shows to SahajCloud.
 */
export function pageIdentity({
  routing,
  prefix,
  home,
}: {
  routing: RoutingMode
  prefix?: string
  home?: string
}): { base: string | null; home: string | null } {
  const base = routing === 'path' && prefix !== undefined && BASE.test(prefix) ? prefix : null
  const homePath = homeRouteFor({ route: home })?.split('?')[0]

  return { base, home: homePath && HOME.test(homePath) ? homePath : null }
}

const BASE = /^(\/[^/?#\s]+)*$/
const HOME = /^(\/[^/?#\s]+)+$/

/**
 * How long the report may wait for an idle moment.
 *
 * Tuning, not a correctness bound: a release during the wait cancels the send (`waiting`, below),
 * so the deadline need not stay under `TEARDOWN_GRACE_MS` (`lib/ownership.ts`) for the POST to go
 * out authenticated.
 */
const IDLE_DEADLINE_MS = 500

/**
 * The report waiting for its idle moment, if one is.
 *
 * Release nulls `atlasAuth.apiKey`, and `applyRequestContext` only attaches `Authorization` when
 * there is one — so a send that outlived its owner would go out *unauthenticated*, or under the
 * key of whichever element replaced it. The server refuses the first, and the catch below then
 * reports it to the host as a problem with their allowed-domains list: their console, our race. A
 * different-key replacement releases at once rather than after the grace window, which is what put
 * this inside the wait. So `releaseAnnouncement` cancels a send that has not started, and gives the
 * flag back — nothing was filed, and the next owner's mount is the one to file.
 */
let waiting: AbortController | null = null

/**
 * Wait for the host's page to be idle, for at most {@link IDLE_DEADLINE_MS}.
 *
 * The report has no deadline of its own — by the docblock below it feeds an admin picker — while
 * the widget's `clients/me`, `geojson` and `regions` reads are what the visitor is waiting for, and
 * all four go to one origin from one mount. So the POST yields rather than competes, the same call
 * the loader already makes before it runs detection at all (`src/loader/index.ts`).
 *
 * **The timer is not a fallback for a missing API. It runs on both paths**, because the failure
 * this guards is a host that *patched* `requestIdleCallback`. Consent managers and performance
 * shims do this, turning it into something that throws or never calls back. Either would otherwise
 * leave this promise pending forever, and since the flag above is already spent, nothing would
 * retry. `resolve` is idempotent, so whichever arrives first wins.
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
 * **Resolves whatever happens.** This runs in a page we do not own, purely to produce a record for
 * an admin panel, so there is no failure here worth surfacing to a viewer — and an unhandled
 * rejection in a host's page is their bug report, not ours. The returned promise exists so a test
 * can wait for the send. The caller fires it and forgets.
 *
 * A refusal is still worth saying out loud, because both kinds name something a person has to fix:
 * **403** is an origin outside a non-empty `allowedDomains` (an empty list allows every origin,
 * as SahajCloud's `clients/report` endpoint does) — and **429** is the 50-mount cap. Neither
 * affects what the visitor sees, and the message says so, because a console error on somebody's
 * site that does not say "your widget is fine" will be read as "your widget is broken".
 *
 * The report is sent on **every** page load rather than only when the fingerprint changed. That
 * gate (#149) made `lastSeen` useless as a liveness signal: an unchanged, healthy embed would
 * report once, ever. The server suppresses an unchanged report for the length of SahajCloud's
 * `EMBED_REPORT_REFRESH_MS`, so the real cost is at most one write per mount per window.
 */
export async function announceEmbed(args: {
  /** The URL shape the router actually uses — not the one that was configured. */
  routing: RoutingMode
  /** What the loader probed, or `null` on a surface it never booted. */
  observed: EmbedFingerprint | null
  /**
   * The mount prefix, in `path` routing only.
   *
   * ⚠ **Without it, path mode poisons the very field it reads back.** The mount is filed from
   * `window.location`, and in path mode the widget's route IS the pathname — so a visitor
   * deep-linked to `/map/gb/london/1204` would file THAT as a mount. SahajCloud matches reported
   * mounts against the page's `base` (and the deprecated `canonical.embed`), so the record would
   * fill with one "mount" per route anybody ever linked to, the operator's picker would no longer
   * contain a nameable page, and the 50-mount cap would be exhausted inside a day of traffic —
   * after which every report 429s and prints on the host's console on every page view.
   *
   * The mount is the subtree root, not the route inside it.
   */
  prefix?: string
  /** The language the widget runs in, which SahajCloud files the page under (#667). */
  locale: string
  /** The script's `home` (or its `atlas` alias), as the loader read it. */
  home?: string
}): Promise<void> {
  const { routing, observed, prefix, locale } = args

  // No loader means nothing was probed: the standalone dev entry and every Ladle story mount the
  // widget directly. A marker asserting an embed nobody measured is exactly the theatre it exists
  // to prevent, so those surfaces publish none — and have nothing to report either.
  if (!observed) return

  // Published on EVERY mount, unlike the report below. It is one idempotent `setAttribute`, and an
  // element that was re-added after a teardown — or after an error boundary cleared the marker and
  // then recovered — is a working embed again and has to say so, or a verification that would have
  // passed reports a page with no attestation on it.
  const identity = pageIdentity(args)

  publishReadiness({
    routing,
    topLevel: observed.topLevel,
    urlWritable: observed.urlWritable,
    locale,
    ...identity,
  })

  if (reported) return

  // **Read here, not carried.** The observation and the page it describes are joined at the moment
  // of sending: the probes are the loader's and cannot be redone, but the URL can be read now, and
  // now is when it is true. `undefined` means this page has no mount the endpoint would store — a
  // `blob:` document, an over-long path — which costs the report and NOT the marker above, since a
  // widget on an unreportable URL is still a widget that booted.
  const mount = currentMount(routing === 'path' ? prefix : undefined)

  if (!mount) return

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
    // The flattening IS the wire shape, named by `EmbedReportBody` rather than left to be whatever
    // a domain type happens to hold — see that type for what the implicit version cost.
    await api.reportEmbed({ ...observed, ...mount, language: locale, ...identity })
  } catch (error) {
    reportIntegrationWarning(
      `could not record this embed with SahajCloud — ${errorMessage(error) ?? 'the request failed'}` +
        ` (mount: ${mount.origin}${mount.pathname}). The widget itself is unaffected; this` +
        ' record only feeds the canonical-URL picker in the Atlas admin.',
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
