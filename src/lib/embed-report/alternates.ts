/**
 * The pages a site itself names as this map in another language (#691): the script's `alternates`
 * list, then the host page's own `<link rel="alternate" hreflang>` rows. Nothing here is guessed.
 *
 * **Every step is a filter, never a throw.** These rows are the host's and nobody's contract, so a
 * bad one costs itself and not the report it rides on.
 */
import type { ClientNominatedPages } from '@/types/payload/payload-types'
import type { RoutingMode } from '@/loader/config'
import type { MountParts } from './mount'

import { mountParts } from './mount'

import { matchLocale } from '@/lib/shape/locale'
import { safeDecode } from '@/lib/shape/path'

/** A page as the host names it: an `hreflang` tag and an address, neither checked yet. */
type Row = { tag: string; href: string }

/** A named page as `POST /api/clients/report` takes it. */
export type NamedPage = MountParts & Pick<ClientNominatedPages[string], 'locale'>

/**
 * ⚠ Kept in step with SahajCloud's `MAX_NOMINATED_PAGES`. The endpoint refuses a longer list
 * **whole**, so a twenty-first row would cost the other twenty.
 */
const MAX_NAMED_PAGES = 20

/** `<hreflang>|<url>` pairs separated by spaces, as `docs/embedding.md` spells them for hosts. */
const scriptRows = (param = ''): Row[] =>
  Array.from(param.matchAll(/([^\s|]+)\|(\S+)/g), ([, tag, href]) => ({ tag, href }))

/** The `<head>`'s rows, in document order. A host can patch `querySelectorAll`. */
function headRows(doc: Document): Row[] {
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

/** A path as a path-routed page files it: raw letters, no trailing slash. */
const asBase = (pathname: string) => safeDecode(pathname).replace(/\/$/, '') || '/'

/** The same site however it is spelled: either scheme, with or without `www.`. */
const bareHost = (origin: string) => origin.replace(/^https?:\/\/(www\.)?/, '')

/**
 * The named pages worth sending: on this site, in a language we publish, each once and never the
 * page itself, which the report already names.
 *
 * The site check only saves bytes. SahajCloud checks every entry against the client's own domain.
 */
export function namedPages({
  param,
  mount,
  routing,
  offered,
}: {
  /** The script's `alternates`, verbatim. */
  param: string | undefined
  /** The page the report names, which a relative address resolves against. */
  mount: MountParts
  routing: RoutingMode
  /** The published locales. A tag meaning none of them is dropped, `x-default` included. */
  offered: readonly string[]
}): NamedPage[] {
  const self = asBase(mount.pathname)
  // In path routing a deep link is served with its own route's rows, which name no map page.
  const onMapPage = routing !== 'path' || asBase(window.location.pathname) === self
  const pages = new Map<string, NamedPage>()

  for (const { tag, href } of [...scriptRows(param), ...(onMapPage ? headRows(document) : [])]) {
    const locale = matchLocale(tag, offered)
    const page = mountParts(href, mount.origin + mount.pathname)

    if (!locale || !page || bareHost(page.origin) !== bareHost(mount.origin)) continue

    const key = asBase(page.pathname)

    if (key === self || pages.has(key)) continue

    // ⚠ Spelled as that page will report itself, its `base` in path routing: SahajCloud keys a
    // trailing slash, or the lowercase percent-encoding WordPress writes, as another page.
    pages.set(key, {
      locale,
      origin: page.origin,
      pathname: routing === 'path' ? key : page.pathname,
    })
  }

  return [...pages.values()].slice(0, MAX_NAMED_PAGES)
}
