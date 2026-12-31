/**
 * Attest that this embed booted, and tell SahajCloud what it found (#153).
 *
 * Two halves of one statement: the marker (`./readiness.ts`) is what a *server-side* verifier reads
 * off the rendered page, the report is what the widget says about itself. SahajCloud trusts them
 * differently — reports nominate a mount, the render decides — so the routing published here is the
 * shape the router actually uses.
 *
 * **Separate from `Widget.tsx` because it has to be assertable.** A `.catch` that was never attached
 * looks exactly like one that was to every pure test of the pieces, and importing `Widget.tsx` would
 * drag mapbox-gl, vaul and every eager view into the node lane (`views/nav-names.ts` argues it too).
 */
import type { RoutingMode } from '@/loader/config'
import type { EmbedFingerprint } from '@/loader/detect'
import type { ReportAlternate } from './alternates'
import type { MountParts } from './mount'

import { alternateLinks, parseAlternatesParam, reportAlternates, samePage } from './alternates'
import { currentMount, mountParts } from './mount'
import { framed } from './overlay'
import { homeRouteFor } from './shape/routing'
import { clearReadiness, publishReadiness } from './readiness'
import { errorMessage, reportIntegrationWarning } from './report'

import api from '@/config/api'
import { matchLocale } from '@/config/i18n-options'

/**
 * Whether this page load has already filed its report. **`releaseAnnouncement` does NOT reset it
 * once sent** — a re-mounted widget has nothing new to tell — but a report released before it was
 * sent was never filed, so that one gives the flag back. ⚠ Lifting this is *safe* but a decision:
 * a host SPA across routes would file a mount per route and exhaust the client's 50-mount cap.
 */
let reported = false

/**
 * Who this page is to SahajCloud beyond its address (sydevs/SahajAtlasWeb#667): the prefix its
 * path router uses, and the home view its script names, as a path with no query. SahajCloud reads
 * the page's canonical pages from them, and `null` is the answer for an embed that has neither —
 * one not path-routing, or whose home view is the world list.
 *
 * ⚠ **A malformed value is NOT guarded here.** `POST /api/clients/report` drops one optional key
 * it refuses and keeps the mount (SahajCloud's `isPageBase` and `isHomeRoute`). A copy of those
 * patterns here would be a second spelling of a rule the endpoint owns, free to drift from it.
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
  return {
    base: routing === 'path' && prefix !== undefined ? prefix : null,
    home: homeRouteFor({ route: home })?.split('?')[0] ?? null,
  }
}

/**
 * The translations the host names for this page (#691): its script's list, then its `<head>` rows.
 *
 * ⚠ **The `<head>` is read only where it describes the map page.** In path routing a deep link is
 * served with the hreflang rows of THAT route, so `/map/nl` would nominate `/fr/map/nl` as a map
 * page. And a framed embed's own `<head>` is the frame's, never the host's.
 */
function namedAlternates(args: {
  observed: EmbedFingerprint
  mount: MountParts
  offered: string[]
  alternates?: string
}): ReportAlternate[] {
  const { observed, mount, offered, alternates } = args
  const pageHref = window.location.href
  const page = mountParts(pageHref)
  const headIsOurs = observed.mode !== 'iframe' && !!page && samePage(page, mount)

  return reportAlternates({
    rows: [...parseAlternatesParam(alternates), ...(headIsOurs ? alternateLinks(document) : [])],
    pageHref,
    mount,
    localeOf: (tag) => matchLocale(tag, offered),
  })
}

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
export async function announceEmbed(args: {
  /** The URL shape the router actually uses — not the one that was configured. */
  routing: RoutingMode
  /** What the loader probed, or `null` on a surface it never booted. */
  observed: EmbedFingerprint | null
  /**
   * The mount prefix, in `path` routing only — the subtree root, not the route inside it.
   *
   * ⚠ **Without it, path mode poisons the field it reads back.** The mount is filed from
   * `window.location`, and in path mode the route IS the pathname, so a deep link files THAT as a
   * mount — one per route anybody linked to, until the 50-mount cap is spent and every report 429s.
   */
  prefix?: string
  /** The page's own language (`pageLocale`), which SahajCloud files the page under (#667). */
  locale: string
  /** The script's `home` (or its `atlas` alias), as the loader read it. */
  home?: string
  /** The languages the operator publishes; a named translation in any other is not sent. */
  offered: string[]
  /** The script's `alternates`, as the loader read it. */
  alternates?: string
  /**
   * Set on our own page when the key is a mobile app's (sydevs/SahajCloud#1435), with whether the
   * app's `SahajAtlasHost` channel is there. No loader observed that page, so it files this alone.
   */
  app?: { channel: boolean }
}): Promise<void> {
  const { routing, prefix, observed, locale, app } = args
  const identity = pageIdentity(args)

  // Published on EVERY mount, unlike the report below. It is one idempotent `setAttribute`, and an
  // element that was re-added after a teardown — or after an error boundary cleared the marker and
  // then recovered — is a working embed again and has to say so, or a verification that would have
  // passed reports a page with no attestation on it.
  if (observed)
    publishReadiness({
      routing,
      topLevel: observed.topLevel,
      urlWritable: observed.urlWritable,
      locale,
      ...identity,
    })

  // Measured, not asserted: any page can frame `sahajatlas.com/?key=<an app key>`, and `main.tsx`
  // branches its own render on the same answer. The other two signals stay asserted — their probes
  // are the loader's, across a seam no value crosses, and `path` routing never reads the second.
  const appTopLevel = !!app && !framed()
  const appMode: EmbedFingerprint['mode'] = appTopLevel ? 'inline' : 'iframe'

  // The flattening IS the wire shape, named by `EmbedReportBody` rather than left to be whatever a
  // domain type happens to hold — see that type for what the implicit version cost. With no loader
  // nothing was probed: the standalone dev entry and every Storybook story mount the widget directly,
  // and an app's map is the one surface that reports without one — about our own page.
  const body = observed
    ? { ...observed, locale, ...identity }
    : app && {
        routing,
        mode: appMode,
        topLevel: appTopLevel,
        urlWritable: true,
        paramPersisted: true,
        // Never a canonical page: SahajCloud makes no app's map the official site for a class.
        canonicalViable: false,
        channel: app.channel,
      }

  // A marker asserting an embed nobody measured is exactly the theatre it exists to prevent, so a
  // surface with nothing to report publishes none either, and the flag is spent once per page.
  if (!body || reported) return

  // **Read here, not carried**: the probes are the loader's and cannot be redone, but the URL can
  // be read now, and now is when it is true. `undefined` is a page with no mount the endpoint would
  // store — a `blob:` document, an over-long path — which costs the report and NOT the marker,
  // since a widget on an unreportable URL is still a widget that booted.
  const mount = currentMount(routing === 'path' ? prefix : undefined)

  if (!mount) return

  reported = true

  const alternates = observed ? namedAlternates({ ...args, observed, mount }) : []
  const send = new AbortController()

  waiting = send

  // Everything from here is inside the try, including the wait: this function is called as
  // `void announceEmbed(...)`, so anything that rejects becomes an unhandled rejection in a page
  // we do not own — a host's bug report for a diagnostic of ours.
  try {
    await whenIdle()

    if (send.signal.aborted) return

    waiting = null
    await api.reportEmbed({ ...body, ...mount, ...(alternates.length ? { alternates } : {}) })
  } catch (error) {
    reportIntegrationWarning(
      `could not record this embed with SahajCloud — ${errorMessage(error) ?? 'the request failed'}` +
        ` (mount: ${mount.origin}${mount.pathname}). The widget itself is unaffected.`,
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
