import type { EmbedFingerprint } from './loader/detect'
import type { LoaderConfig } from './loader/config'
import type { LegacyRecord, MountDecision } from './lib/shape'

import r2wc from '@r2wc/react-to-web-component'
import { type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { QueryClientProvider, useSuspenseQuery } from '@tanstack/react-query'
import { createActor } from 'xstate'

import App, { RootBoundary } from './App'
import AtlasRouter from './router'
import atlasAuth from './config/api/auth'
import api, { clientQuery } from './config/api'
import embed from './config/embed'
import { queryClient } from './config/query-client'
import i18n from './config/i18n'
import { bootLocale } from './config/locale'
import { bootApproxLocation } from './config/store'
import { useLocale } from './hooks/use-locale'
import { usePublishedNode } from './hooks/use-published-node'
import { bindThemeRoot, resolveTheme, setThemeHost, themeSetting } from './hooks/use-theme'
import { ELEMENT_NAME } from './lib/element'
import { releaseAnnouncement } from './lib/embed-announce'
import { createOwnershipMachine } from './lib/ownership'
import { classifyError, reportIntegrationWarning, reportInternalError } from './lib/report'
import { WIDGET_SCOPE_CLASS } from './lib/scope'
import { adoptStyles } from './styles/sheet'
// ⚠ Both by folder path, never a tier barrel: a barrel carries everything it re-exports into
// this entry's eager graph (`App.tsx` has the measurement).
import { Spinner } from './components/atoms/Spinner'
import { ErrorFallback, ResetErrorBoundary } from './components/molecules/Fallbacks'
import {
  homeRegionOf,
  homeRouteFor,
  legacyTarget,
  mountDecision,
  mountPrefix,
  routeFromParam,
} from './lib/shape'

// **This bundle is no longer what a host loads.** `auto.js` (`src/loader/`) is the one script in
// the snippet: it parses the configuration off its own URL, creates or adopts the element, waits
// until the element is near the viewport, and only then imports this module and calls `boot`. So a
// host pays about 3 KiB up front, and nothing here runs on a page whose embed is never scrolled to.

/**
 * The custom element's React root. Nothing renders above this, which is why the
 * outermost boundary sits here rather than deeper: from here it also covers `<Atlas>`'s
 * own render body — the mount decision, the theme read, the i18n read — and the router
 * itself. None of those are visible from the boundary inside `<App>`.
 */
export default function Widget() {
  return (
    <RootBoundary>
      <AtlasBoot />
    </RootBoundary>
  )
}

/**
 * Settles an old link and the path prefix before the router exists, and nothing else. **A path
 * embed names its own prefix, as `base` on the script** (sydevs/SahajAtlasWeb#667), so it is known
 * before this element exists and the router mounts at once, like query mode's — the host owns the
 * page, so the host knows where its part of the pathname ends. The home region arrives with the
 * record (`adoptHome`).
 */
function AtlasBoot() {
  const { config } = embed
  // The page's fragment, until an old link's record is found: then the same link, spelling today's
  // route. Empty beside a route in `?atlas=`, which outranks it, so nothing is looked up for one.
  const [hash, setHash] = useState(() =>
    routeFromParam(window.location.search) ? '' : window.location.hash,
  )

  // ⚠ **Claimed HERE, not in `Atlas`, because `PathPrefix` below issues a request.** While this
  // lived one component down, the path-prefix read went out unauthenticated, came back 401, threw
  // to the boundary, and degraded every path embed to query — with a warning blaming the client
  // record, which was blameless. Found in a browser: the fallback it lands in renders perfectly.
  if (!atlasAuth.apiKey) {
    atlasAuth.apiKey = config.key
  }

  const legacy = legacyTarget(hash)

  if (config.key && legacy && 'record' in legacy) {
    return <LegacyLinkBoot apiKey={config.key} record={legacy.record} onResolved={setHash} />
  }

  if (config.routing !== 'path' || !config.key) return <Atlas hash={hash} />

  // Presence, not validity. `mountDecision` reads the value itself and names what was wrong with
  // one it refuses, as it does for every other unhonourable path config.
  if (config.base !== undefined) return <Atlas hash={hash} />

  // ⚠ **A path embed with no `base` still waits for the client record**, whose `canonical.embed`
  // named the prefix before `base` existed (#667) — every path embed installed before then, and
  // deprecated. The wait costs nothing in its own use case: a host on path routing serves the
  // subtree, so its server has already rendered the content as children of the element.
  return <PathBoot apiKey={config.key} hash={hash} />
}

/**
 * Asks SahajCloud where a link to the retired atlas points now, then hands the same link back with
 * today's route in it, so everything below reads it as any other `#!/…` link. A record that is
 * gone, or a read that fails, hands back no link: the home view, never another class's page.
 */
function LegacyLinkBoot({
  apiKey,
  record,
  onResolved,
}: {
  apiKey: string
  record: LegacyRecord
  onResolved: (hash: string) => void
}) {
  useWarmLanguage(apiKey)

  useEffect(() => {
    let live = true

    void api
      .getLegacyPath(record)
      .catch((error: unknown) => {
        reportInternalError(error, 'legacy link')

        return undefined
      })
      .then((path) => {
        if (live) onResolved(path ? `#!${path}` : '')
      })

    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `record` is parsed afresh per render, and one link is looked up once
  }, [onResolved])

  return <BootSurface />
}

/**
 * Warms the language reads from a screen that waits above `App` (#198). `App`'s own warm-up effect
 * does not exist yet there, so the config and the translations would queue behind that wait instead
 * of beside it — the serialized order PR #168 measured as a visible language flip.
 */
function useWarmLanguage(apiKey: string) {
  useEffect(() => {
    if (!apiKey) return

    api.warmConfig()
    // The SAME key `App` warms, or the merge is two requests and one is read by nobody — hence
    // `bootLocale` and the boot singleton's own `locale`, exactly as `App` resolves it.
    api.warmTranslations(bootLocale(window.location.search, embed.config.locale))
  }, [apiKey])
}

/** What the client record answers a path embed: the mount prefix, and the home region's route. */
type PathAnswer = { value?: string; region?: string }

/**
 * Reads the prefix, then gets out of the way. ⚠ **The read sits behind the boundary. The widget
 * does NOT.** Rendering `<Atlas>` as its child put the router, the theme wrapper and all of `App`
 * inside the `Suspense` and `ErrorBoundary` below: a throw escaping `App`'s own boundaries was
 * reported as `'path prefix'`, and a failed BACKGROUND refetch tore the whole widget down.
 */
// shortcut: a path embed with no `base` serves one page on one host, and waits a `clients/me`
// round trip before it routes; delete this, `PathPrefix` and `mountPrefix` once a release of
// SahajAtlasWordpress and of legacy wemeditate.com are both out, each sending `base`.
function PathBoot({ apiKey, hash }: { apiKey: string; hash: string }) {
  // `undefined` means "not answered yet". `{ value: undefined }` means "answered: no
  // usable prefix", which is a real answer and must not be mistaken for still waiting.
  const [resolved, setResolved] = useState<PathAnswer>()

  useWarmLanguage(apiKey)

  useEffect(() => {
    reportIntegrationWarning(
      '`routing=path` with no `base=` on the embed script is deprecated: the widget reads its ' +
        'path prefix from the client record for now, which serves one page on one host. Add ' +
        '`base=` naming the path of the page the widget is on (for example `base=/map`).',
    )
  }, [])

  if (resolved) {
    return <Atlas recordRead hash={hash} prefix={resolved.value} region={resolved.region} />
  }

  return (
    /* Its OWN provider, over the same module-singleton client `Providers` uses — the tree's own
       lives inside `App`, below the router this read exists to construct. Sharing the singleton is
       what keeps it free: `AppShell`'s `clientQuery` read is then a cache hit. It sits ABOVE the
       boundary, so the failure screen below — whose retry resets the query — is inside it. */
    <QueryClientProvider client={queryClient}>
      {/* Only a rejected API key falls back to `<Atlas />`, and so to QUERY routing; any FURTHER
          failure gets `BootFailure`. ⚠ **A `ResetErrorBoundary`, not a bare one**, whose
          `QueryErrorResetBoundary` makes the retry re-read the record. ⚠ **And it must report**:
          degrading renders perfectly, so a throw here otherwise looks like a blameless record. */}
      <ResetErrorBoundary
        context="path prefix"
        fallbackRender={({ error, resetErrorBoundary }) =>
          classifyError(error) === 'config' ? (
            <Atlas hash={hash} />
          ) : (
            <BootFailure error={error} onRetry={resetErrorBoundary} />
          )
        }
      >
        <Suspense fallback={<BootSurface />}>
          <PathPrefix apiKey={apiKey} onResolved={setResolved} />
        </Suspense>
      </ResetErrorBoundary>
    </QueryClientProvider>
  )
}

/**
 * The box both boot-time surfaces render into. ⚠ **The theme root and the provider stack live
 * inside `Atlas`, below the point where path mode waits**, so this is the smallest thing that can
 * be styled at all: the scope class and the theme class, which every rule in our injected
 * stylesheet is rewritten to sit under, and where the theme tokens are declared.
 */
function BootShell({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${WIDGET_SCOPE_CLASS} ${resolveTheme(themeSetting(embed.config.theme))}`}
      translate="no"
    >
      {children}
    </div>
  )
}

/**
 * What an embed shows while it looks up an old link, or a path embed while it reads its prefix.
 * ⚠ **Not `null`, and not `BootFallback` either**: the richer panel draws the route's own chrome,
 * and the route is what the wait is for. `Spinner` is an atom and calls no `useTranslation`, so
 * unlike a view it cannot suspend inside a Suspense fallback, which would throw.
 */
function BootSurface() {
  return (
    <BootShell>
      <div className="flex h-full w-full items-center justify-center p-8">
        <Spinner color="secondary" />
      </div>
    </BootShell>
  )
}

/**
 * What it shows when the record cannot be read for any reason but a refused key: the same screen,
 * in the visitor's own language, that query mode reaches for the same failure. ⚠ **`canReport` is
 * false as a surface limit, not as policy** — `ReportIssueModal`'s host mounts inside `App` and
 * portals into the theme root, and neither exists yet here, so the action would open nothing.
 */
function BootFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <BootShell>
      <ErrorFallback canReport={false} error={error} resetErrorBoundary={onRetry} />
    </BootShell>
  )
}

function PathPrefix({
  apiKey,
  onResolved,
}: {
  apiKey: string
  onResolved: (resolved: PathAnswer) => void
}) {
  const { data: client } = useSuspenseQuery(clientQuery(apiKey))
  const value = mountPrefix(client.canonical?.embed, window.location.host)
  const region = homeRegionOf(client)

  // An effect, not a render-body call: setting a parent's state during render is a
  // React error, and this component's whole job is to hand its answer upward and
  // unmount.
  useEffect(() => {
    onResolved({ value, region })
  }, [value, region, onResolved])

  return null
}

/** A stable module function, as `usePublishedNode` requires: the root and its watcher, bound. */
function publishThemeRoot(element: HTMLDivElement | null) {
  bindThemeRoot(element, themeSetting(embed.config.theme))
}

function Atlas({
  hash,
  prefix,
  region,
  recordRead = false,
}: {
  /** The page's fragment, or an old link in today's spelling (`AtlasBoot`). */
  hash: string
  prefix?: string
  region?: string
  /** The client record is already in hand, so its home region is final (deprecated path boot). */
  recordRead?: boolean
}) {
  // Reads once per render from the boot singleton (`config/embed.ts`), rather than
  // from props. Configuration arrives on the loader's script URL, so it is known
  // before this element exists, and there is nothing for the element to observe —
  // see that module for why it is not a prop.
  const { config } = embed

  // NB: the initial locale is applied by App's AppShell effect (from `defaultLocale`
  // below), which runs once on mount and again only if the host changes it. Do not
  // call i18n.changeLanguage here in the render body — it re-fired on every render
  // before, racing the effect's own switch.

  // Where the widget boots, and whether its route reaches the URL — decided ONCE, on the first
  // render. Guarded to a ref, because the widget re-renders reactively (a locale change), and
  // re-deciding would teleport the visitor back to the embed's default route. React may discard and
  // retry this render, which stays safe: the decision is a pure read of the URL plus the config.
  const mount = useRef<MountDecision>(undefined)

  // The route the page's own address shows. A path embed with no `base` has the record by now, so it
  // knows the home region too. Every other embed starts with the script's default, and `App` adopts
  // the region later.
  const home = homeRouteFor({ route: config.home, region })

  // `path` is the opt-in third case: the route is the pathname under the host's `base`. `query` is
  // the normal case, `?atlas=` on the host's own URL — a real, indexable, shareable link on their
  // domain. `memory` is a degradation, taken only where the document refuses `replaceState`; ⚠ a
  // sandboxed iframe is NOT that case, as `src/components/AGENTS.md` records.
  if (!mount.current) {
    mount.current = mountDecision({
      routing: config.routing,
      search: window.location.search,
      pathname: window.location.pathname,
      // The fragment routes nothing now, so a host's `#respond` anchor is none of our business
      // (#92). Only our own old `#!/…` links are read, and the history drops one at boot.
      hash,
      base: config.base,
      prefix,
      home,
      urlWritable: embed.observed?.urlWritable,
    })
  }

  // Reported once, from the render that decided it. A `routing=path` that could not
  // be honoured — no usable `base`, or a page outside it — says so here, which
  // is the difference between a host discovering their server config is unused and
  // believing it works.
  const { warning } = mount.current

  useEffect(() => {
    if (warning) reportIntegrationWarning(warning)
  }, [warning])

  // `atlas=` on the script is the old name of `home=`. ⚠ Said here and not in the loader, whose
  // size every host pays on every page view: the loader only carries the flag across.
  const usesAtlasAlias = config.alias

  useEffect(() => {
    if (usesAtlasAlias)
      reportIntegrationWarning(
        '`atlas=` on the embed script is deprecated: use `home=` for the view the bare page ' +
          'shows. A script with both gets `home`.',
      )
  }, [usesAtlasAlias])

  // One name for the one decision: it picks the router below AND is the `linkable` mode axis handed
  // to the tree. Deriving both from the same const is what stops a later reader from answering "is
  // our route in the URL?" a second, divergent way. Memory mode costs what it always did — the route
  // is not in the URL and Back leaves the host page — and `linkable` is how the tree asks (#115).
  const linkable = mount.current.mode === 'query' || mount.current.mode === 'path'
  const hasMap = config.map

  // The widget scopes its theme to this wrapper, so it never mutates the host page's `<html>`, and
  // the wrapper carries WIDGET_SCOPE_CLASS on the same element as the theme class: every rule in
  // our injected stylesheet is rewritten to sit under that class (issue #91), and the scoped
  // `dark:`/`rtl:` variants resolve both against one ancestor.

  // ⚠ Published from the callback ref, and `App` waits for it — `usePublishedNode` says why.
  // Anything later, and a portal read in `App`'s first render lands on the host's `<body>`,
  // outside the scoped stylesheet.
  const { node: themeRoot, adopt: adoptThemeRoot } =
    usePublishedNode<HTMLDivElement>(publishThemeRoot)
  const { locale: activeLocale, t } = useLocale()

  // The URL shape the router ACTUALLY uses, handed down for the readiness marker to attest (#153) —
  // not `config.routing`, which is the shape somebody ASKED for and a path embed does not always
  // get: `mountDecision` degrades to query when the prefix is missing or the page sits outside it.
  // A marker carrying a request rather than a finding is worth nothing to the verifier reading it.

  // **The attesting itself deliberately does NOT happen here.** `AppShell` publishes it, below the
  // app error boundary, because a boundary catches during the commit's layout phase and this
  // component's effect would run after it — so a widget that threw on its first render would have a
  // marker published over its own error screen (`App.tsx`).
  const attested = mount.current.routing

  const atlas = (
    /* display:contents keeps the wrapper out of the layout while still carrying the theme class
       and brand CSS vars down. `lang` tracks the ACTIVE locale beside `dir`: a French atlas on an
       English site was announced with English pronunciation (WCAG 3.1.2). `translate="no"` keeps
       Google Translate out of text nodes React owns, whose next update to one throws (#239). */
    <div
      ref={adoptThemeRoot}
      // Deliberately NOT tenant-named (#156). The name lives on the client record and
      // arrives below this element, inside App's Suspense — so a named landmark would
      // have to change its accessible name after load, which is a worse thing to do
      // to a screen-reader user than omitting a name that is redundant on the
      // tenant's own site anyway. It must never resolve empty: WebKit drops the role
      // entirely when it does.
      aria-label={t('countries.title')}
      className={`${WIDGET_SCOPE_CLASS} ${resolveTheme(themeSetting(config.theme))}`}
      dir={i18n.dir(activeLocale)}
      lang={activeLocale}
      role="region"
      style={{ display: 'contents' }}
      translate="no"
    >
      {themeRoot && (
        <App
          inline
          apiKey={config.key ?? ''}
          defaultLocale={config.locale}
          hasMap={hasMap}
          linkable={linkable}
          prefix={mount.current.prefix}
          routing={attested}
        />
      )}
    </div>
  )

  // This never switches after the first render — `mount` is a ref — so it cannot
  // remount the tree mid-session.
  return (
    <AtlasRouter
      home={home}
      mode={mount.current.mode}
      path={mount.current.path}
      prefix={mount.current.prefix}
      // Final once the script names a home, or the record is in hand; otherwise `App` adopts the
      // region when the record arrives, and nothing is written until then.
      settled={recordRead || home !== undefined}
    >
      {atlas}
    </AtlasRouter>
  )
}

// ===== THE CUSTOM ELEMENT ===== //

// r2wc's element implements three standard callbacks. The third, `attributeChangedCallback`,
// is the one that matters here — see the constructor below.
type AtlasElement = HTMLElement & {
  connectedCallback(): void
  disconnectedCallback(): void
}

/**
 * r2wc's own "am I connected" flag, a globally registered symbol. r2wc sets it true in its
 * constructor and renders from `attributeChangedCallback` whenever it is set, so an element with
 * any observed attribute would mount React before `connectedCallback`, and the one-per-page rule
 * would then refuse an element that had already mounted, in a message that was not true.
 */
const R2WC_CONNECTED = Symbol.for('r2wc.connected')

// No `props`: the element observes no attributes; everything came off the loader's script URL
// (`config/embed.ts`). **`shadow: 'open'` is the boundary this element exists to put up (#236)**:
// a host selector cannot match inside a shadow root at any specificity, so the leak class
// `all: revert` could only blunt — 24 of 72 page checks across the WordPress theme fleet — is gone.

// Two things still cross, both intended. Inherited properties arrive from `<sahaj-atlas>` as they
// do at any element, which is why the baseline in `styles/globals.css` does NOT retire with the
// reset. And a host rule aimed at `sahaj-atlas` itself still sets that element's own box: their
// slot, legitimately theirs. `open` keeps the widget inspectable, and closed buys nothing.
const AtlasElementBase = r2wc(Widget, { shadow: 'open' }) as unknown as new () => AtlasElement

// Which element owns the page (`lib/ownership.ts`). ⚠ Neither action may throw, or the actor
// stops for good: `reportIntegrationWarning` swallows a throwing console, and the release is
// assignments and idempotent DOM writes.
const ownership = createActor(
  createOwnershipMachine<AtlasElement>().provide({
    actions: {
      release: releaseOwnership,
      refuse: () =>
        reportIntegrationWarning(
          `only one <${ELEMENT_NAME}> runs per page — this one will not render.`,
        ),
    },
  }),
).start()

const currentOwner = () => ownership.getSnapshot().context.owner

/** Releases the page-global state an element owned. Idempotent. */
function releaseOwnership() {
  atlasAuth.apiKey = null
  queryClient.clear()
  setThemeHost(null)

  // The attestation is page-global state like the rest of this: a host SPA that
  // unmounted the widget would otherwise leave a marker standing over a page with no
  // embed on it. One call, like its two neighbours — the flag and the marker belong to
  // `announceEmbed` to release, not to us to poke.
  releaseAnnouncement()
}

class SahajAtlasElement extends AtlasElementBase {
  /** Whether this element's shadow root already holds our sheet. A reconnect must not re-adopt. */
  private adopted = false

  constructor() {
    super()
    // The reset stays although this element observes no attributes: what guarantees the ordering is
    // a language rule rather than a version of r2wc — base-class field initialisers run inside
    // `super()`, so a derived constructor body always follows them.
    ;(this as unknown as Record<symbol, boolean>)[R2WC_CONNECTED] = false
  }

  connectedCallback() {
    ownership.send({
      type: 'connect',
      element: this,
      keyChanged: atlasAuth.apiKey !== embed.config.key,
    })

    // Refused: another element stands as owner, and the machine has said so.
    if (currentOwner() !== this) return

    // **Before `super`, which is what mounts React.** The stylesheet no longer lives in the host's
    // `<head>`, because a document sheet cannot reach into a shadow root (`styles/sheet.ts`), so
    // adopting it IS the styling and a frame of unstyled widget is the cost of doing it late. Only
    // the element that renders adopts: a refused duplicate above has already returned.
    if (this.shadowRoot && !this.adopted) {
      this.adopted = true
      adoptStyles(this.shadowRoot)
    }

    // Before the first render too: `auto` reads the host's background behind this element.
    setThemeHost(this)
    super.connectedCallback()
  }

  disconnectedCallback() {
    ownership.send({ type: 'disconnect', element: this })

    super.disconnectedCallback()
  }
}

/**
 * Defines the element and hands it the configuration the loader parsed, once the element is near
 * the viewport. It deliberately takes no element: defining the tag upgrades whatever is already in
 * the document, so a second parameter would only invite someone to think this renders into it.
 *
 * **Nothing is sent from here, and nothing about the host's URL arrives here either**: defining an
 * element is not a mount, and this can be called on a page whose element never renders, so a report
 * filed here could attest to one that never exists. `AppShell` sends it once the widget rendered.
 *
 * `geo` is the default export of `/geo.js`, which the loader waited for (`GEO_WAIT_MS`): the
 * visitor's approximate location, known before the first render, or `null`.
 */
export function boot(
  config: LoaderConfig,
  observed: EmbedFingerprint | null = null,
  geo: unknown = null,
): void {
  embed.config = config
  embed.observed = observed
  bootApproxLocation(geo)

  // Guarded: `customElements.define` throws NotSupportedError on a name that is
  // already registered, and two copies of the embed script on one page is a plausible
  // mistake. The second copy is a no-op with a note to the console, not an exception
  // in the host's.
  if (customElements.get(ELEMENT_NAME)) {
    reportIntegrationWarning(
      `<${ELEMENT_NAME}> is already defined — the embed script is on this page twice.`,
    )
  } else {
    customElements.define(ELEMENT_NAME, SahajAtlasElement)
  }
}
