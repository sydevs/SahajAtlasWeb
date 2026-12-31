/**
 * The pages a site itself names as this map in another language (#691): the host page's own
 * `<link rel="alternate" hreflang>` rows, and the script's `alternates` list. Sent with the embed
 * report, so SahajCloud can check a translation before anybody opens it. Nothing here is guessed.
 *
 * **Every step is a filter, never a throw.** These rows are the host's and nobody's contract, so a
 * bad one costs itself and not the report it rides on.
 */
import type { ClientNominatedPages } from '@/types/payload/payload-types'
import type { MountParts } from './mount'

import { mountParts } from './mount'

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
    const href = pair.slice(bar + 1)

    // An empty address would resolve to the page itself.
    return bar > 0 && href ? [{ tag: pair.slice(0, bar), href }] : []
  })
}

/** One page however it is spelled: a host redirects between its `www.` twins and slashes. */
const bareHost = (origin: string) => new URL(origin).host.replace(/^www\./, '')
const pageKey = ({ origin, pathname }: MountParts) =>
  bareHost(origin) + pathname.replace(/\/(?=$|\?)/, '')

/** Whether two addresses are one page, whatever `www.` or trailing slash each carries. */
export const samePage = (a: MountParts, b: MountParts): boolean => pageKey(a) === pageKey(b)

/**
 * The named pages worth sending: on this site, in a language we publish, each once and never the
 * page itself, which the report already names. An earlier row wins, so pass the script's first.
 *
 * The site check only saves bytes. SahajCloud checks every entry against the client's own domain.
 */
export function reportAlternates({
  rows,
  mount,
  localeOf,
}: {
  rows: AlternateRow[]
  /** The page the report names, which a relative address resolves against. */
  mount: MountParts
  /** The published locale a tag means, if any. `x-default` means none. */
  localeOf: (tag: string) => string | undefined
}): ReportAlternate[] {
  const pages = new Map<string, ReportAlternate>()

  for (const { tag, href } of rows) {
    const locale = localeOf(tag)
    const parts = mountParts(href, mount.origin + mount.pathname)

    if (!locale || !parts || bareHost(parts.origin) !== bareHost(mount.origin)) continue
    if (samePage(parts, mount) || pages.has(pageKey(parts))) continue

    pages.set(pageKey(parts), { locale, ...parts })
  }

  return [...pages.values()].slice(0, MAX_REPORT_ALTERNATES)
}
