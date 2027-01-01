import type { Locale } from '@/types'

// This imports the module directly, not the `shape` barrel.
// The barrel would pull every codec into this file's graph.
// This file is part of the eager payload.
import { routeFromParam } from './shape/routing'

/**
 * Narrows an unknown thrown value to a displayable message.
 *
 * A rejection is not always an `Error`. A thrown string or a plain object would make
 * `error.message` render as `undefined`. It could also throw inside an error fallback.
 * React cannot recover from a throw there. Both fallbacks call this function. This keeps
 * the screen text and the report's `error` field in sync for the same failure, instead
 * of one side silently showing a generic line.
 *
 * The function returns `undefined` when there is nothing useful to show. The caller then
 * supplies its own localized generic sentence.
 */
export function errorMessage(error: unknown): string | undefined {
  if (error == null) return undefined
  if (typeof error === 'string') return error || undefined

  // Everything below can throw on a hostile value — a throwing `message` getter, a null-prototype
  // object, a throwing `toString`/`Symbol.toPrimitive`. Both callers render this inside an error
  // boundary's own fallback, where a throw is unrecoverable and would blank the whole widget on the
  // host page, so this function must never throw.
  try {
    if (typeof error === 'object' && 'message' in error) {
      const { message } = error as { message: unknown }

      return typeof message === 'string' && message ? message : undefined
    }

    const text = String(error)

    // `String({})` produces "[object Object]". This is noise on screen, and it is
    // worse than useless as report context. Treat it as nothing to show.
    return text && text !== '[object Object]' ? text : undefined
  } catch {
    return undefined
  }
}

// ── Failure classification (issue #89) ──────────────────────────────────────────

/**
 * What kind of failure reached an error boundary.
 *
 * The point is not diagnosis. The point is deciding what to say and what to offer.
 * A retry is a lie for a region that does not exist. "See nearby events" is a lie
 * for a dropped connection. Asking a viewer to report their own offline state
 * wastes everyone's time.
 */
export type ErrorKind = 'offline' | 'server' | 'not-found' | 'config' | 'unknown'

/**
 * Throws a failure that already knows its own kind.
 *
 * Every `throw` this codebase writes goes through this function, so `classifyError` reads a field
 * instead of pattern-matching our English. Regexing "Region not found:" back out of the message
 * turns a developer string into a contract: reword it and every dead-region link silently degrades
 * to `unknown`, with lint, typecheck and the unit lane all green. Same reasoning as
 * `RegistrationRefusedError` (`src/config/api/mutate.ts`), which carries a code instead of prose.
 *
 * The message stays free-form. It exists for us, in a report, never for the screen.
 */
export const atlasError = (kind: ErrorKind, message: string): Error =>
  Object.assign(new Error(message), { kind })

// This lists the valid kinds as a set. A stray `{ kind: 'whatever' }` from a host page
// or a third-party rejection cannot pass as a valid classification.
const ERROR_KINDS: Record<ErrorKind, true> = {
  offline: true,
  server: true,
  'not-found': true,
  config: true,
  unknown: true,
}

// An OWN property, not `in`: `in` walks the prototype chain, so `{ kind: 'toString' }` would pass
// and `classifyError` would return a "kind" with no policy behind it — an error screen with no
// message and no buttons. `hasOwnProperty.call` rather than `Object.hasOwn` (ES2022), because the
// widget runs in any browser the host page opens in.
const isErrorKind = (value: unknown): value is ErrorKind =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(ERROR_KINDS, value)

// Native `fetch` rejects with a TypeError whose wording differs per engine ("Failed to fetch" /
// "NetworkError when attempting to fetch resource." / "Load failed"), so this matches the wording
// as well as the type: a TypeError is just as often our own bug, and a programming error deserves
// the report action that `offline` suppresses.
const NETWORK_MESSAGE = /failed to fetch|networkerror|network request failed|load failed/i

/**
 * Narrows an unknown thrown value to the kind of failure it represents.
 *
 * This runs inside an error fallback, like `errorMessage` above. So it must never
 * throw. A hostile value — a throwing getter, or a null-prototype object — resolves to
 * `unknown` instead of blanking the widget on someone else's page.
 *
 * Order matters here. Our own tag wins outright. An HTTP status comes next, because it
 * proves a server answered. That outranks anything `navigator.onLine` claims.
 * `navigator.onLine` comes last, as the weakest signal. It reports only whether the
 * machine has a link, not whether this request could travel it.
 */
export function classifyError(error: unknown): ErrorKind {
  try {
    // One read covers both duck-typed shapes: our tag, and a PayloadSDKError's
    // status. This code avoids `instanceof` everywhere. `instanceof` fails across
    // realms, such as an iframe or a worker, and the widget runs inside host pages
    // we do not own.
    const { kind, status, name } =
      typeof error === 'object' && error !== null
        ? (error as { kind?: unknown; status?: unknown; name?: unknown })
        : {}

    if (isErrorKind(kind)) return kind

    if (typeof status === 'number') {
      if (status === 401 || status === 403) return 'config'
      if (status === 404) return 'not-found'
      if (status >= 500) return 'server'
    }

    // A zod parse failure — SahajCloud's shape drifting from ours — maps to `unknown`, not a kind
    // of its own: a drift deserves a retry for the same reason any unrecognised failure does (a
    // partial deploy, a cached response, a transient upstream shape), and naming a cause the viewer
    // cannot act on buys nothing the report's thrown message does not already carry.

    // Only the browser can say the viewer is offline. `fetch` rejects with the same TypeError for a
    // dropped connection, a DNS failure, SahajCloud being down, a rejected CORS preflight and a CSP
    // that omits `connect-src` — "you appear to be offline" blames the wrong party in four of those
    // and suppresses the report action, so a network TypeError reads as `server` unless confirmed.
    const seemsOffline = typeof navigator !== 'undefined' && navigator.onLine === false
    const message = errorMessage(error)

    if (name === 'TypeError' && message && NETWORK_MESSAGE.test(message)) {
      return seemsOffline ? 'offline' : 'server'
    }

    if (seemsOffline) return 'offline'

    return 'unknown'
  } catch {
    return 'unknown'
  }
}

/**
 * How the widget's own console output identifies itself in a host page's log, which is
 * full of somebody else's lines. This string matches the custom element's tag name,
 * but it serves a different purpose: this one is a log prefix. `Widget.tsx` owns the
 * element name.
 */
const LOG_PREFIX = 'sahaj-atlas'

// ── Automatic error reporting (issue #108) ──────────────────────────────────────

/**
 * Which classified kinds earn a Sentry event. `offline` and `not-found` stay silent, for the
 * reasons `ERROR_POLICY` already applies wherever a viewer can see them. The rest a maintainer can
 * act on: **`server`** is SahajCloud down or a CORS/CSP block read as one, **`config`** a wrong or
 * expired API key, **`unknown`** ours. Each row is one line to flip, on purpose.
 */
const REPORTED_KINDS: Record<ErrorKind, boolean> = {
  offline: false,
  'not-found': false,
  server: true,
  config: true,
  unknown: true,
}

/**
 * How this module talks to the loaded SDK. This is one function wide, so nothing
 * above the seam ever holds a Sentry object. The import's shape stays a local
 * concern.
 */
type Reporter = (error: unknown, kind: ErrorKind, context: string) => void

/**
 * The load, memoized for the life of the page. `undefined` means never attempted. A
 * promise that resolves to `null` means the load was attempted and is unavailable.
 * The code remembers this on purpose (see `captureError`).
 */
let reporterLoad: Promise<Reporter | null> | undefined

/**
 * A hard ceiling on events per page load, and a count of how many have gone. `dedupeIntegration`
 * compares only against the previous event, so a screen failing several ways in a loop slips
 * through it. The cap matters more here than in an app that owns its page: a runaway render loop
 * on somebody else's site spends their visitor's bandwidth and our quota.
 */
const MAX_EVENTS_PER_PAGE = 10
let sent = 0

/**
 * The DSN, if reporting is live at all, read per call rather than once at module load. An absent
 * `VITE_SENTRY_DSN` is the default posture and the important one: the `import()` below is never
 * reached, so the SDK is never fetched. The host veto beside it is gone (#149); reports carry no
 * cookies, no breadcrumbs and no session replay, and the host page reaches Sentry as origin+path.
 */
function reportingDsn(): string | null {
  const dsn = import.meta.env.VITE_SENTRY_DSN

  return typeof dsn === 'string' && dsn ? dsn : null
}

/**
 * Which deploy an event came from. `import.meta.env.MODE` cannot answer it: every `vite build` runs
 * in `production` mode, Cloudflare previews included (#232). The default is `production` so an
 * unset variable mislabels nothing that matters, and `DEV` keeps a developer's own DSN out of that
 * bucket — it is false for every build, so it cannot touch the preview/production split.
 */
function reportingEnvironment(): string {
  return (
    import.meta.env.VITE_SENTRY_ENVIRONMENT || (import.meta.env.DEV ? 'development' : 'production')
  )
}

/**
 * Builds the reporter: fetches the SDK, sets up a client, hands back the one call.
 * **A `BrowserClient` on a private `Scope`, deliberately, not `Sentry.init`** — `init` installs
 * global `onerror`/`onunhandledrejection` handlers on a page this widget does not own, capturing
 * the host's exceptions into our project. A scope we own captures only the errors we hand it.
 */
async function loadReporter(dsn: string): Promise<Reporter | null> {
  // Dynamic on purpose: `report.ts` sits in the eager graph — App, Widget, the Link atom and every
  // fallback import it — so a static import would put the whole SDK in front of first paint for the
  // vast majority of sessions that never fail. Only a visitor already looking at a broken widget
  // pays for it.
  const {
    BrowserClient,
    Scope,
    dedupeIntegration,
    defaultStackParser,
    linkedErrorsIntegration,
    makeFetchTransport,
  } = await import('@sentry/browser')

  // Whether the ingest endpoint has refused us. See the transport below. This latch
  // is what makes "one blocked request, not one per error" true.
  let refused = false

  const client = new BrowserClient({
    dsn,
    /**
     * The fetch transport, wrapped so the first refusal is the last attempt. Sentry's own does not
     * learn from a blocked request: its only back-off comes from `X-Sentry-Rate-Limits` on a
     * *response*, which a CSP-blocked request never produces, so a host whose `connect-src` omits
     * the ingest origin would get one blocked request per reported failure for the page's life.
     */
    transport: (options) => {
      // The second argument matters on a page we do not own. Left off, the transport calls
      // `getNativeImplementation('fetch')`, and if anything on the host has wrapped `window.fetch`
      // — as every analytics and consent script does — that call creates a hidden iframe in their
      // `<head>` to recover a clean copy, on every failed send.
      const inner = makeFetchTransport(options, (...args) => fetch(...args))

      return {
        ...inner,
        send: (envelope) => {
          if (refused) return Promise.resolve({})

          return Promise.resolve(inner.send(envelope)).catch(() => {
            refused = true

            return {}
          })
        },
      }
    },
    stackParser: defaultStackParser,
    environment: reportingEnvironment(),
    // Unset, `dataCollection` collects every category. `userInfo` is the one this client reaches:
    // left on, every event asks Sentry to store the visitor's IP (`infer_ip: 'auto'`), read off the
    // request itself where no `beforeSend` can scrub it. ⚠ An integration added below brings its
    // category with it, on, unless it is switched off here.
    dataCollection: { userInfo: false },
    // On by default, this gives a thrown string a synthetic stack trace of this
    // seam's own frames: it points at the reporter, never at the failure.
    attachStacktrace: false,
    // The same cap the human report uses for a thrown message, from one place. `exception.value`
    // is otherwise uncapped: `applyClientOptions` truncates only `if (maxValueLength)` and there is
    // no default. A thrown message is not always ours — engines build their own, sometimes out of
    // the very URL this file is careful never to send.
    maxValueLength: MAX_ERROR_LENGTH,
    // Both override a default that reaches outside the widget. ⚠ `release` is pinned with `''`, not
    // `undefined`, which the client fills in with `??` from the host's `window.SENTRY_RELEASE`;
    // frames resolve by debug ID instead (#130), and this repo deploys evergreen, so
    // `vite.config.ts` sets `release.inject: false` too (#143). `sendClientReports` posts a beacon.
    release: '',
    sendClientReports: false,
    // **Explicit and minimal, and required — not for the reason it looks like.** A bare `new
    // BrowserClient(...)` installs no defaults; what makes the option load-bearing is `Client.init`
    // running `integrations.some(...)`, which throws on `undefined` inside a fallback where a throw
    // blanks the widget. `dedupe` collapses the `Link`-per-row case, `linkedErrors` walks `cause`.
    integrations: [dedupeIntegration(), linkedErrorsIntegration()],
    beforeSend: (event, hint) => {
      // **Scrubs the carriers a host could have written to**: `getCombinedScopeData` always merges
      // `getGlobalScope()`, whose carrier is keyed by the SDK's *version string*, so a host running
      // this same `@sentry/browser` version shares it with us (#95 found the same cross-tenant
      // contamination between two Fathom trackers, one layer down).
      event.tags = {
        'atlas.kind': event.tags?.['atlas.kind'],
        'atlas.context': event.tags?.['atlas.context'],
        'atlas.route': event.tags?.['atlas.route'],
      }
      // ⚠ **A delete-list, not an allowlist** — calling it one was a false claim until #130.
      // `debug_meta` survives only because nothing deletes it, and source-map symbolication (#130)
      // depends on exactly that, so whoever converts this must carry the field across;
      // `report.sentry.test.ts` is the guard. Dropping `extra` also drops a thrown plain object.
      delete event.user
      delete event.extra
      delete event.contexts
      delete event.breadcrumbs

      // `request.url` is set rather than deleted: the host page is the most useful field on the
      // event, and `hostPageUrl` is the form we are allowed to have — origin and path, never the
      // query or fragment, which on somebody else's site can carry a password-reset token, an OAuth
      // `#access_token` or an email address. The widget's own route travels as `atlas.route` (#154).
      event.request = { url: hostPageUrl() }

      // Attachments are appended after this hook, so nothing above can delete
      // one. Only the host could have set it, since we never attach, and that
      // is exactly why it goes.
      if (hint) hint.attachments = []

      return event
    },
  })

  const scope = new Scope()

  scope.setClient(client)
  client.init()

  return (error, kind, context) => {
    // This clones a child scope per event. Tags set on the shared scope persist,
    // so a session's second failure would otherwise arrive wearing the first
    // one's kind. A mislabelled event is worse than an unlabelled one.
    const event = scope.clone()

    event.setTag('atlas.kind', kind)
    event.setTag('atlas.context', context)
    event.setTag('atlas.route', widgetRoute())
    event.captureException(error)
  }
}

/**
 * The widget's own route, for a crash report, or `undefined`. **The one part of the URL that is
 * ours to send**: `hostPageUrl` strips the whole query because a host's can carry a reset token,
 * and the route rides in that same query, so reading it back out by name restores the diagnostic
 * without the leak. `routeFromParam` refuses anything that is not a site-relative path.
 */
function widgetRoute(): string | undefined {
  try {
    return routeFromParam(window.location.search)
  } catch {
    return undefined
  }
}

/**
 * Hands a classified failure to Sentry, if there is anything to hand it to.
 *
 * The caller never awaits this, and it never throws. The caller sits inside an error
 * fallback. There, an uncaught rejected promise becomes an unhandled rejection in the
 * host's console, and a throw blanks the widget on their page.
 */
function captureError(error: unknown, kind: ErrorKind, context: string): void {
  const dsn = reportingDsn()

  if (!dsn || !REPORTED_KINDS[kind] || sent >= MAX_EVENTS_PER_PAGE) return

  sent += 1

  // This remembers the failure too, not just the success. A host whose CSP omits the ingest origin,
  // or whose network drops the chunk, fails this import every time, so retrying on every error
  // would turn one broken screen into a stream of blocked requests — exactly the console noise this
  // seam exists to avoid. One attempt gets one answer, for the life of the page.
  reporterLoad ??= loadReporter(dsn).catch(() => null)

  reporterLoad.then((send) => send?.(error, kind, context)).catch(() => {})
}

/**
 * Records a failure the widget has already absorbed (issues #89, #108). Since #108 every
 * ErrorBoundary reports through here via `ResetErrorBoundary`, as do the imperative callers that
 * swallow something and carry on. Each has already degraded gracefully, so nothing here may throw;
 * but a swallowed failure nobody ever sees is how a broken recovery path survives for months.
 *
 * **The single call site the error reporter is wired into** (#108), so `@sentry/browser` is imported
 * from exactly one place. The console line is unconditional and comes first — the only signal on a
 * build with no DSN — and **its level follows the table that decides what is worth an event**, since
 * a dead link must not put a red error in a stranger's log. Both halves are guarded both ways.
 */
export function reportInternalError(error: unknown, context: string): void {
  // This classifies the error once and shares the result. `classifyError` never
  // throws, since it guards its own body. Computing it twice could let the log and
  // the event disagree about what happened.
  const kind = classifyError(error)

  try {
    // This uses two calls, not one computed member, because `no-console` allows
    // `warn`/`error` only by name. A `console[level]` form reads as a banned
    // `console.log` to the rule, and fails the lint gate.
    const line = `[${LOG_PREFIX}] ${context}`

    if (REPORTED_KINDS[kind]) console.error(line, error)
    else console.warn(line, error)
  } catch {
    // Nothing left to do. A logger that throws is not worth a second attempt.
  }

  try {
    captureError(error, kind, context)
  } catch {
    // Nothing left to do, for the same reason. `captureError` is written not to
    // throw. This line is a guarantee, not merely an expectation.
  }
}

/**
 * Records a host-side integration mistake: the embed script included twice, or a second
 * `<sahaj-atlas>` element on one page (issue #92). Same seam as `reportInternalError`, at `warn`.
 *
 * **It stays console-only, and that is a decision, not an omission** (issue #108), though each case
 * renders nothing on a real customer's page while every gate here stays green. Both fire before the
 * host's attributes have been read, and #95's posture says an opt-out you can outrun is not one; a
 * misconfiguration also recurs per pageview, so a doubled embed would post on every load with no
 * host-side way to stop it. If the blind spot proves real, queue these and flush them once the
 * attributes are read, rather than dropping the gate.
 */
export function reportIntegrationWarning(message: string): void {
  try {
    console.warn(`[${LOG_PREFIX}] ${message}`)
  } catch {
    // Nothing left to do. A logger that throws is not worth a second attempt.
  }
}

/**
 * The context auto-attached to every issue report: everything the viewer should not
 * have to type. This assembles from the widget's own route plus the host page's
 * globals, so a report arrives with enough detail to reproduce it (issue #79).
 */
export type ReportContext = {
  /** The in-widget route (`location.pathname`), e.g. `/india/pune/e/42`. */
  path: string
  /** The host page the widget is embedded in (`window.location.href`). */
  pageUrl: string
  /** The active UI locale. */
  locale: Locale
  /**
   * The client record's public name. ⚠ `sendReport` deliberately drops it rather than sending it,
   * and says why, so nothing downstream of this type has ever read it.
   */
  client?: string
  /** The browser string, for reproducing rendering / CSP-specific breakage. */
  userAgent: string
  /** Whatever was thrown, when the report was opened from an error CTA. */
  error?: string
}

export type ReportContextInput = {
  path: string
  locale: Locale
  client?: string | null
  error?: string | null
  /** Injectable so the node test lane — and a server render — can build one without a DOM. */
  pageUrl?: string
  userAgent?: string
}

/**
 * The host page, as origin plus path only. `location.href` is deliberately avoided: a host's query
 * or fragment can carry a password-reset token, an OAuth `#access_token` or an email address, and a
 * report is emailed onward to admins (#80), landing in mailboxes under a far weaker posture than the
 * page it came from. Nothing diagnostic is lost — the in-widget route travels separately, as `path`.
 */
const hostPageUrl = () => {
  if (typeof window === 'undefined') return ''

  try {
    const url = new URL(window.location.href)

    return `${url.origin}${url.pathname}`
  } catch {
    return ''
  }
}

// This reads the global behind a guard. The unit lane runs in node, and a host may
// server-render the widget, so this global is not guaranteed to exist.
const browserAgent = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)

/**
 * The cap for the thrown message. This text is server-controlled: a zod parse
 * failure serializes every issue and can run to multiple KB. This text also rides
 * along in the payload.
 */
const MAX_ERROR_LENGTH = 500

/**
 * This function is pure, given its inputs. The browser-derived fields default from
 * the live globals, but callers can pass them in instead. This keeps the function
 * testable, and it never throws outside a browser. Blank optional fields are omitted,
 * instead of carried as `null` or `''`, which keeps the payload a readable summary of
 * what is actually known.
 */
export function buildReportContext({
  path,
  locale,
  client,
  error,
  pageUrl = hostPageUrl(),
  userAgent = browserAgent(),
}: ReportContextInput): ReportContext {
  return {
    path,
    pageUrl,
    locale,
    userAgent,
    ...(client ? { client } : {}),
    ...(error ? { error: error.slice(0, MAX_ERROR_LENGTH) } : {}),
  }
}

/**
 * What the report form POSTs to SahajCloud's shared `/api/user-submissions`
 * (sydevs/SahajCloud#695, #813). `api.sendReport` maps this onto the collection's own body,
 * notably `pageUrl` to `hostUrl`, and clamps each context value to the bound it enforces.
 *
 * `answers` is keyed by the names the OPERATOR authored on the form, because that is what the
 * collection matches on. `form` is the id those names belong to — the two travel together, and a
 * row naming neither is refused.
 */
export type ReportPayload = {
  form: number
  answers: Record<string, string>
  /** The `Reply-To` address, when the form asked for one and the viewer filled it in. */
  senderEmail?: string
  turnstileToken: string
  context: ReportContext
}
