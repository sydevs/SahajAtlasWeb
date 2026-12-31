/**
 * The pages a site itself names as this map in another language (#691): the host page's own
 * `<link rel="alternate" hreflang>` rows, and the script's `alternates` list. Sent with the embed
 * report, so SahajCloud can check a translation before anybody opens it. Nothing here is guessed.
 *
 * **Every step is a filter, never a throw.** These rows are the host's and nobody's contract, so a
 * bad one costs itself and not the report it rides on.
 */
import type { ClientNominatedPages } from '@/types/payload/payload-types'
import type { RoutingMode } from '@/loader/config'
import type { MountParts } from './mount'

import { mountParts } from './mount'
import { matchLocale } from './shape/locale'
import { safeDecode } from './shape/path'

/** A page as the host names it: an `hreflang` tag and an address, neither checked yet. */
type AlternateRow = { tag: string; href: string }

/** A named page as `POST /api/clients/report` takes it. */
export type ReportAlternate = MountParts & Pick<ClientNominatedPages[string], 'locale'>

/**
 * ⚠ Kept in step with SahajCloud's `MAX_NOMINATED_PAGES`. The endpoint refuses a longer list
 * **whole**, so a twenty-first row would cost the other twenty.
 */
const MAX_REPORT_ALTERNATES = 20

/** The rows the host page prints, in document order. A host can patch `querySelectorAll`. */
export function alternateLinks(doc: Document): AlternateRow[] {
  try {
    const links = doc.head.querySelectorAll<HTMLLinkElement>(
      'link[rel~="alternate"][hreflang][href]',
    )

    // `href` the property, which the browser has already resolved against the document.
    return Array.from(links, (link) => ({ tag: link.hreflang, href: link.href }))
  } catch {
    return []
  }
}

/**
 * The script's `alternates`: `<hreflang>|<url>` pairs separated by spaces, the one character a URL
 * never contains. The spelling is host-facing, in `docs/embedding.md`.
 */
export function parseAlternatesParam(value: string | undefined): AlternateRow[] {
  return (value ?? '').split(/\s+/).flatMap((pair) => {
    const bar = pair.indexOf('|')

    return bar > 0 ? [{ tag: pair.slice(0, bar), href: pair.slice(bar + 1) }] : []
  })
}

/** A path as a path-routed page files it: raw letters, no trailing slash. */
const spelled = (pathname: string) => safeDecode(pathname).replace(/\/$/, '') || '/'

/** The same site however it is spelled: either scheme, with or without `www.`. */
const bareHost = (origin: string) => origin.replace(/^https?:\/\/(www\.)?/, '')

/**
 * The named pages worth sending: on this site, in a language we publish, each once and never the
 * page itself, which the report already names. An earlier row wins, so pass the script's first.
 *
 * The site check only saves bytes. SahajCloud checks every entry against the client's own domain.
 */
export function reportAlternates({
  rows,
  mount,
  routing,
  offered,
}: {
  rows: AlternateRow[]
  /** The page the report names, which a relative address resolves against. */
  mount: MountParts
  routing: RoutingMode
  /** The published locales. A tag meaning none of them is dropped, `x-default` included. */
  offered: readonly string[]
}): ReportAlternate[] {
  const pages = new Map<string, ReportAlternate>()
  // Every row that survives the host check below is on this page's own site, so the path alone
  // separates two pages.
  const self = spelled(mount.pathname)

  for (const { tag, href } of rows) {
    const locale = matchLocale(tag, offered)
    const parts = mountParts(href, mount.origin + mount.pathname)

    if (!locale || !parts || bareHost(parts.origin) !== bareHost(mount.origin)) continue

    // ⚠ Spelled as that page will report itself: a path-routed page files its `base`. SahajCloud
    // keys two percent-spellings alike, but keeps a trailing slash, so that half lists it twice.
    if (routing === 'path') parts.pathname = spelled(parts.pathname)

    const key = spelled(parts.pathname)

    if (key !== self && !pages.has(key)) pages.set(key, { locale, ...parts })
  }

  return [...pages.values()].slice(0, MAX_REPORT_ALTERNATES)
}
