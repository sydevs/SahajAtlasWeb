import type { PaletteRoles } from '@/config/theme/palette'
import type { RoutingMode } from '@/loader/config'

import { type ReactNode, Suspense, lazy, useEffect, useLayoutEffect, useMemo } from 'react'
import { Helmet } from 'react-helmet-async'
import { useQuery } from '@tanstack/react-query'
import { ErrorBoundary } from 'react-error-boundary'

import { useLocale } from './hooks/use-locale'
import Providers from './providers'
import api, { clientQuery } from './config/api'
import { BrandTheme } from './config/theme/BrandTheme'
import { THEME_COLOR } from './config/theme/theme-color'
import { useTheme } from './hooks/use-theme'

import { homeRegionOf, homeRouteFor } from '@/lib/shape'
import { atlasError, reportInternalError } from '@/lib/report'
import { clearReadiness } from '@/lib/readiness'
import { announceEmbed } from '@/lib/embed-announce'
import { APP_CLIENT_TYPE } from '@/types/client'
import { hasNativeHost } from '@/hooks/use-native-host'
import embed from '@/config/embed'
import { useHomeRoute } from '@/config/routing'
// ⚠ By FILE path, not the folder's barrel: that also exports `FallbackAlert`, which reads the
// recovery ladder and the filter counts and would bring them into the eager graph (2.0 KiB gz).
import { ErrorFallback } from '@/components/organisms/Fallbacks/ErrorFallback'
import { Spinner } from '@/components/atoms/Spinner'
import { APP_SURFACE } from '@/components/organisms/Fallbacks/FallbackShell'
import { ResetErrorBoundary } from '@/components/organisms/Fallbacks/ResetErrorBoundary'
import { BootFallback } from '@/views/BootFallback'
// ⚠ Imports the component's own path, NOT the `@/components/organisms` barrel. The barrel
// re-exports `Mapbox`, so importing ANYTHING through it pulls the map and `react-map-gl` straight
// back into the eager graph: measured in a browser, an embed fetched all 485 KiB gz through this
// one import, with `FullInterface` already behind `lazy`.
import { ReportIssueModal } from '@/components/organisms/ReportIssueForm'
import { type Surface, WidgetModeContext } from '@/config/mode'
import livePreview from '@/config/live-preview/protocol'
import '@/styles/globals.css'
// Registers the self-hosted typeface's faces (#91). This is a side-effect import beside the
// stylesheet, because that is what it is — the part of our CSS a `url()` in an
// injected stylesheet cannot express. See src/styles/fonts.ts.
import '@/styles/fonts'
import '@/config/i18n'
import i18n from '@/config/i18n'
import { applyLocale, bootLocale, pageLocale, servedLocale } from '@/config/locale'
import { useAvailableLocales } from '@/hooks/use-available-locales'
import { ServedLocaleContext, useServedLocale } from '@/hooks/use-served-locale'
import { hostHtmlLangDetector } from '@/config/i18n-options'
import { useLocalePick } from '@/config/store'

// The boundary that keeps `react-map-gl` (and therefore mapbox-gl) out of the eager graph:
// every interface form is a lazy chunk. Live preview is lazy for its own reason: it is
// admin-only, so the controller lands in a chunk nobody else fetches.
const FullInterface = lazy(() => import('@/views/FullInterface'))
const InlineEmbedView = lazy(() => import('@/views/InlineEmbedView/InlineEmbedView'))

const LivePreviewController = lazy(() =>
  import('@/components/live-preview/LivePreviewController').then((m) => ({
    default: m.LivePreviewController,
  })),
)

// ===== APP ===== //

/**
 * The last rung, for a failure in the things every other fallback is built on (issue #92).
 * `ErrorFallback` is rich, localized and themed, and sits INSIDE `Providers` and `BrandTheme`, so a
 * throw from either — or from the query client or the i18n boot — used to unmount the widget with
 * nothing reported, leaving a hole in the host's layout rather than a dead page: hence unnoticed.
 */
function RootFallback() {
  // Depends on none of them: no `t()`, no theme token, no Tailwind class a CSS-injection failure
  // could have taken, no query client — which is why it lives here, not beside its richer siblings
  // in `components/organisms/Fallbacks`. Inline styles set spacing only, inheriting the host's
  // colour and font; untranslated English is the price of a fallback that cannot itself fail.
  return (
    <div role="alert" style={{ padding: '24px', fontSize: '14px', textAlign: 'center' }}>
      This content could not be loaded. Please reload the page.
    </div>
  )
}

/**
 * The boundary that renders it. Exported because the widget entry mounts a SECOND one
 * outside the router (`Widget.tsx`): this one covers `Providers`/`BrandTheme` and the
 * app — including the standalone entry, which is why it stays here — while the entry's
 * copy additionally covers the router, the theme wrapper, and the mount decision
 * itself, none of which anything below could catch.
 */
export function RootBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      FallbackComponent={RootFallback}
      onError={(error) => {
        reportInternalError(error, 'widget root')
        // The readiness marker attests a WORKING embed, and this rung means there isn't one
        // (#153): left up, SahajCloud's verifier would find the attestation beside a static
        // "could not be loaded" panel and adopt it as a region's canonical URL. A no-op where
        // nothing published one — the standalone entry and every Storybook story.
        clearReadiness()
      }}
    >
      {children}
    </ErrorBoundary>
  )
}

type AppProps = {
  /** The client's public key, which every read sends. `main.tsx` takes it from `?key=` or the dev environment; the embed takes the script's `key`. Without it the widget refuses to start. */
  apiKey?: string
  /** The client's brand palette, painted onto the widget's own root. Only the standalone build passes it, since the embed reads the palette from the client record. */
  brand?: PaletteRoles
  /** Set by the standalone build (`main.tsx`), where the page is the atlas's own and so advertises its canonical and `og:url`. The embed leaves it off, since the `<head>` there is the host's. */
  standalone?: boolean
  /** Where the atlas opens (`config/mode.ts`). Decided once, by the entry. */
  surface?: Surface
  /** Whether the route on screen is in the URL, and so shareable. True for the standalone build and the query and path routers; the embed passes false in memory mode, where the document refuses `replaceState`. */
  linkable?: boolean
  /** The URL shape the router really uses, which the readiness marker attests (#153). */
  routing?: RoutingMode
  /** The path prefix, in `path` routing — what the embed report files as the mount. */
  prefix?: string
}

/**
 * The whole widget below the embed boundary: providers, brand theme, error and loading fallbacks
 * and the interface for the chosen `surface`. `main.tsx` mounts it for the standalone site and
 * `Widget.tsx` for the `<sahaj-atlas>` embed. A view never renders it, so a view's story draws
 * the view alone.
 */
export default function App({
  apiKey,
  brand,
  standalone = false,
  surface = 'expanded',
  linkable = true,
  routing = 'query',
  prefix,
}: AppProps) {
  const hasMap = surface !== 'no-map'
  const inline = surface !== 'expanded'

  // Warms the map/hierarchy caches (the boot locale's feed plus the region tree) the moment the API
  // key is available, in parallel with the client bootstrap the tree suspends on, so region/map data
  // is not serialized behind clients/me. Fire-and-forget and idempotent; AppShell still performs the
  // real reads. It stays out of the lazy interface chunk because the PARALLELISM is the point.
  useEffect(() => {
    if (apiKey) api.warmCaches(bootLocale(window.location.search, embed.config.locale))
  }, [apiKey])

  // The language and the copy are warmed beside `clients/me`, or the widget paints in English and
  // then switches in front of the viewer. PR #168 measured it: warmed in parallel, the config
  // settled 1 ms after `clients/me`; serialized behind it, the flip was visible. `PathBoot` in
  // `Widget.tsx` fires the same pair, reading the client record above this component in path mode.
  useEffect(() => {
    if (!apiKey) return

    api.warmConfig()
    // ⚠ **`bootLocale`, not `i18n.language`.** The detected tag is not what `AppShell` will ask
    // for: the script's `locale=fr` reaches it as `embed.config.locale`, which no detector reads, and a
    // browser's `en-US` narrows to `en` in `preferredLocale`. Warming the raw tag fills a key
    // nothing reads — the flip this effect exists to prevent, paid for.
    api.warmTranslations(bootLocale(window.location.search, embed.config.locale))
  }, [apiKey])

  return (
    <RootBoundary>
      <Providers>
        <BrandTheme apiKey={apiKey} palette={brand}>
          <ServedLocale>
            <Suspense fallback={<StandIn fillsWindow={!inline} />}>
              {/* `context` names this one in a report: below here a drawer failed to load; here the
                widget failed to boot. That is why it and the root boundary are the only two to take
                the readiness marker down (#153) — a failed drawer is still a working widget, and
                over-clearing spends SahajCloud's three-strike verification budget. */}
              <ResetErrorBoundary
                FallbackComponent={ErrorFallback}
                context="app"
                onError={clearReadiness}
              >
                <AppShell
                  apiKey={apiKey}
                  hasMap={hasMap}
                  inline={inline}
                  linkable={linkable}
                  prefix={prefix}
                  routing={routing}
                  standalone={standalone}
                />
              </ResetErrorBoundary>
              {/* Inside the Suspense boundary, outside the app's ERROR boundary: "Report an issue"
              opens over ErrorFallback, and gets a boundary of its own since nothing above would
              catch a throw. Not lazy-loaded: the path is reached FROM a failure, where a chunk
              fetched on open is the second thing to fail. ⚠ It costs 37.6 KiB gz eager (#96). */}
              <ErrorBoundary
                fallbackRender={() => null}
                // Failing to nothing is right on screen, but it must not also fail to
                // nothing in the log: this is the one boundary whose fallback leaves NO
                // trace a viewer could report, so this seam is the only way anyone learns
                // the reporting affordance is the thing that broke (issue #108).
                onError={(error) => reportInternalError(error, 'report modal')}
              >
                <ReportIssueModal apiKey={apiKey} />
              </ErrorBoundary>
            </Suspense>
          </ServedLocale>
        </BrandTheme>
      </Providers>
    </RootBoundary>
  )
}

/**
 * Resolves the locale every SahajCloud read keys on, once, for every reader (`useServedLocale`).
 *
 * ⚠ **A provider, not a hook each reader calls**: one writer, around thirty readers, several per
 * results row (`docs/rules/i18n-and-state.md`). It wraps the report modal, `AppShell`'s sibling.
 * ⚠ **Here rather than beside the hook**, whose readers must not inherit the config layer this
 * reads (`use-served-locale.ts`).
 */
function ServedLocale({ children }: { children: ReactNode }) {
  const offered = useAvailableLocales()
  const picked = useLocalePick((state) => state.picked)

  const served = servedLocale({
    hostLocale: embed.config.locale,
    htmlLang: hostHtmlLangDetector.lookup(),
    offered,
    picked,
    search: window.location.search,
  })

  return <ServedLocaleContext.Provider value={served}>{children}</ServedLocaleContext.Provider>
}

// ===== APP SHELL ===== //

type AppShellProps = {
  apiKey?: string
  standalone: boolean
  hasMap: boolean
  inline: boolean
  linkable: boolean
  routing: RoutingMode
  prefix?: string
}

/**
 * What stands in while the interface's code arrives. The map-first form fills the window and gets
 * the boot panel: its interface is fixed and inset-0, so a stand-in must be too, or it collapses
 * to its own content height at the top of the screen. The inline form has a box of its own, which
 * a spinner fills.
 */
function StandIn({ fillsWindow }: { fillsWindow: boolean }) {
  if (fillsWindow) return <BootFallback />

  return (
    // No visible "Loading…": the spinner says it to a screen reader, and the text's height would
    // push the spinner off centre.
    <div className={APP_SURFACE}>
      <Spinner color="secondary" />
    </div>
  )
}

function AppShell({
  apiKey,
  standalone,
  hasMap,
  inline,
  linkable,
  routing,
  prefix,
}: AppShellProps) {
  if (!apiKey) throw atlasError('config', 'Missing api key.')

  // ⚠ **Not a suspense read, so that the interface can draw before the API answers.** The record
  // decides nothing about the layout. `ClientGate` does the waiting and the throwing instead, and
  // WHERE it sits is the decision: inside each drawer view, so a slow or failed API shows in the
  // panel, beside the heading and a live map, rather than replacing the whole interface.
  const { data: client } = useQuery(clientQuery(apiKey))
  const { locale, t } = useLocale()
  const { theme } = useTheme()
  const clientLoaded = !!client

  // Query mode mounts before the record, so the router adopts the home region here (`adoptHome`).
  // A layout effect, so the swap lands before the first paint; `ClientGate` holds the drawer until
  // the record is in, so the world list is never drawn and then left. A path embed with `base`
  // adopts here too; one without read the record before it mounted (`Widget.tsx`), so this is moot.
  const { adopt } = useHomeRoute()

  useLayoutEffect(() => {
    if (!client) return
    adopt(homeRouteFor({ route: embed.config.home, region: homeRegionOf(client) }))
  }, [adopt, client])

  // The page's own language, not the one on screen: a visitor's `?locale=` or pick must not move
  // the page SahajCloud files under it. Null until the offered set lands, which is what holds the
  // report below back.
  const offered = useAvailableLocales()
  const offeredKnown = offered !== null
  const ownLocale = pageLocale({
    hostLocale: embed.config.locale,
    offered,
    htmlLang: hostHtmlLangDetector.lookup(),
  })

  /**
   * Attests that the widget booted, and tells SahajCloud what it found (#153). It lives below the
   * app error boundary on purpose: `componentDidCatch` runs in the commit's layout phase and a
   * parent's `useEffect` in the passive phase after it, so from the widget's own root a synchronous
   * first-render failure would publish a marker over the "could not be loaded" screen, permanently.
   */
  useEffect(() => {
    // `clientLoaded` proves the widget reached the API, so the marker cannot precede a successful
    // boot and a failed read never publishes one. "Try again" remounts and re-publishes.
    if (clientLoaded && ownLocale)
      void announceEmbed({
        routing,
        observed: embed.observed,
        prefix,
        locale: ownLocale,
        home: embed.config.home,
        // Our own page only: in an embed, a global of the channel's name is the host's.
        app:
          standalone && client?.type === APP_CLIENT_TYPE ? { channel: hasNativeHost() } : undefined,
      })
  }, [clientLoaded, routing, prefix, ownLocale, standalone, client?.type])

  // ⚠ **The client record's `locale` is deliberately NOT read.** The widget's language should match
  // the page it is embedded in, and `<html lang>` says that per page. `servedLocale`
  // (`config/locale.ts`) holds the chain, with and without the host's `locale` list.
  const served = useServedLocale()

  // ⚠ **The one caller of `applyLocale`** (`config/locale.ts`): #168 found two owners of its
  // fetch, resource write and `changeLanguage` disagreeing within a frame, the last effect winning.
  // A LAYOUT effect, so the switch is decided before paint. The picker only stores its answer
  // (`useLocalePick`); this effect applies it.
  useLayoutEffect(() => {
    // ⚠ **It waits for the offered set**: no language can be proven published before it lands, and
    // resolving against the `['en']` floor first fetched an English bundle a `?locale=fr` page
    // never shows (#740). Until then the compiled English. A read that FAILS settles as that
    // floor, so the switch does happen — to English.
    if (offeredKnown) void applyLocale(served)
    // `offered` is rebuilt per render, so this keys on whether it landed; `served` carries which
    // set it was.
  }, [offeredKnown, served])

  // Fathom injects OUR tracker script into the HOST's page. ⚠ There is NO host-side opt-out:
  // `analytics="false"` was one, but the element observes no attributes at all (`Widget.tsx`) and
  // the loader parses no such parameter (`docs/embedding.md` lists it among the ignored ones). What
  // gates analytics is `VITE_FATHOM_ID` plus the record's primary domain. Never restore the claim.
  const primaryDomain = useMemo(
    () =>
      client?.allowedDomains
        ?.split('\n')
        .map((domain) => domain.trim())
        .find(Boolean) ?? '',
    [client?.allowedDomains],
  )

  return (
    <WidgetModeContext.Provider value={{ standalone, hasMap, linkable }}>
      {/* Standalone only. ⚠ **`lang`/`dir` on <html> are an OUTPUT here, not an input** — embedded,
          the host's `<html lang>` describes THEIR content and is evidence this widget reads
          (`hostHtmlLangDetector`); here the document is ours, so WCAG 3.1.1 makes us replace
          `index.html`'s `lang="en"`. No loop: the detector refuses our own scope class. */}
      {standalone && (
        <Helmet htmlAttributes={{ lang: locale, dir: i18n.dir(locale) }}>
          {/* The title for every view that names none; a view's own overrides it. On React 19
              Helmet's `<title>` leaves `<head>` with the view that rendered it, so without this a
              region view would fall back to `index.html`'s English placeholder. */}
          <title>{t('countries.title')}</title>
          <meta content={locale} property="og:locale" />
          {/* The browser's own chrome (iOS's status bar, Android's toolbar) follows the theme the
              widget resolved, which a `?theme=` can force away from the device's. */}
          <meta content={THEME_COLOR[theme]} name="theme-color" />
        </Helmet>
      )}
      {livePreview.active && (
        <Suspense fallback={null}>
          <LivePreviewController />
        </Suspense>
      )}
      <Suspense fallback={<StandIn fillsWindow={!inline} />}>
        {inline ? (
          <InlineEmbedView primaryDomain={primaryDomain} />
        ) : (
          <FullInterface primaryDomain={primaryDomain} />
        )}
      </Suspense>
    </WidgetModeContext.Provider>
  )
}
