/**
 * What the widget tells SahajCloud about the page it is on, built from what the loader observed and
 * what the page says now. No state and no request: `./announce.ts` decides when it is sent.
 */
import type { ClientEmbedMetadata } from '@/types/payload/payload-types'
import type { RoutingMode } from '@/loader/config'
import type { EmbedFingerprint } from '@/loader/detect'
import type { NamedPage } from './alternates'
import type { MountParts } from './mount'

import { namedPages } from './alternates'
import { currentMount } from './mount'

import { framed } from '@/lib/overlay'
import { homeRouteFor } from '@/lib/shape/routing'

/** What `App` knows about this embed. */
export type EmbedFacts = {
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
  offered: readonly string[]
  /** The script's `alternates`, as the loader read it. */
  alternates?: string
  /**
   * Set on our own page when the key is a mobile app's (sydevs/SahajCloud#1435), with whether the
   * app's `SahajAtlasHost` channel is there. No loader observed that page, so it files this alone.
   */
  app?: { channel: boolean }
}

type StoredMount = ClientEmbedMetadata[string]

/**
 * The `POST /api/clients/report` body. Each optional half is typed off the record SahajCloud stores
 * it on, so a renamed key upstream fails here after the next resync. `canonicalViable` stays home:
 * the endpoint has no such field, and only the share link reads it.
 */
export type EmbedReport = Omit<EmbedFingerprint, 'canonicalViable'> &
  MountParts & { alternates?: NamedPage[] } & (
    | (Required<Pick<StoredMount, 'locale' | 'base' | 'home'>> & { channel?: never })
    | (Required<Pick<StoredMount, 'channel'>> & { locale?: never; base?: never; home?: never })
  )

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

/** An app's map, which no loader observed: our own page, so only the framing is measured. */
function appObservation(routing: RoutingMode, channel: boolean) {
  // Measured, not asserted: any page can frame `sahajatlas.com/?key=<an app key>`.
  const topLevel = !framed()

  return {
    routing,
    mode: topLevel ? ('inline' as const) : ('iframe' as const),
    topLevel,
    urlWritable: true,
    paramPersisted: true,
    channel,
  }
}

/**
 * The report for this page, or `undefined` for a surface with nothing to say: one no loader booted
 * and no app opened (the dev entry, a story), or a page with no mount the endpoint would store.
 *
 * **The address and the `<head>` are read here**, not carried from the loader: its probes cannot be
 * redone, but these can be read now, and now is when they are true.
 */
export function embedReport(facts: EmbedFacts): EmbedReport | undefined {
  const { routing, prefix, observed, locale, offered, app } = facts
  const mount = currentMount(routing === 'path' ? prefix : undefined)

  if (!mount) return undefined
  if (!observed) return app && { ...appObservation(routing, app.channel), ...mount }

  const { mode, topLevel, urlWritable, paramPersisted } = observed
  const alternates = namedPages({ param: facts.alternates, mount, routing, offered })

  return {
    mode,
    topLevel,
    urlWritable,
    paramPersisted,
    // What the script asked for; the marker says what the router does.
    routing: observed.routing,
    ...mount,
    locale,
    ...pageIdentity(facts),
    ...(alternates.length > 0 && { alternates }),
  }
}
