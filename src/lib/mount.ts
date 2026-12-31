/**
 * Which page this embed is mounted on, reduced to what may leave it (#149, #153).
 *
 * **Every page address the report sends is reduced here**, the mount and the translations a host
 * names (`./alternates.ts`) alike, to the two fields `POST /api/clients/report` stores it under. Everything else the widget
 * reports — how it is framed, whether it can write the URL, whether a parameter survives — is a
 * probe rather than a URL, and lives in `loader/detect.ts`. The one type that joins a mount to an
 * observation is the request body (`config/api/mutate.ts`), where a wire shape belongs.
 *
 * Pure and DOM-free, so the node lane can assert the property that matters most, below.
 */

/** A mount, split the way `POST /api/clients/report` takes it. */
export type MountParts = {
  /** Bare `scheme://host[:port]` — no trailing slash, no path. */
  origin: string
  /** Rooted path, carrying at most a WordPress `?p=<digits>`. Never a fragment. */
  pathname: string
}

/**
 * The one query string a reported path may carry: a WordPress default permalink.
 *
 * Kept character-for-character in step with SahajCloud's `WORDPRESS_PERMALINK_RE`: the endpoint
 * **rejects** a path it does not recognise rather than stripping it, so a spelling that disagrees
 * with the server's is a 400 on every report rather than a quiet difference.
 */
const WORDPRESS_PERMALINK_RE = /^\?p=\d+$/

/**
 * The rest of what the endpoint will accept, kept in step with `embedReportSchema`: a payload the
 * server refuses is a **400 on every single load** of that page, with the widget rendering
 * perfectly. The `http(s)` and leading-slash checks matter for one document type — a `blob:` URL
 * reports a pathname of `https://site.com/uuid`, unstorable. The lengths are the schema's `.max()`.
 */
const REPORTABLE_PROTOCOL = /^https?:$/
const MAX_ORIGIN = 255
const MAX_PATHNAME = 512

/**
 * Reduce the page's URL to the mount. **The host's query string and fragment never leave the
 * page**: either can carry a password-reset token, an email address or an `#access_token`, so
 * `hostPageUrl()` (`src/lib/report.ts`) strips the same before anything reaches Sentry.
 *
 * **`?p=<digits>` is the one exception, not a softening of that** (#153): WordPress default
 * permalinks make every page `/?p=<id>`, so discarding the query collapses every post onto one
 * mount, and anything appended is refused whole — a post id is not seeker input, `utm_source` is.
 *
 * ⚠ **Not the same function as `hostPageUrl()`, and they must not be merged.** That one builds an
 * issue report a human reads, so this carve-out would put a host's `?p=` into an email.
 *
 * `base` is what a relative `href` resolves against; without one, a relative `href` is no mount.
 */
export function mountParts(href: string | null | undefined, base?: string): MountParts | undefined {
  try {
    const url = new URL(String(href), base)

    // Not `url.href` minus the extras: reading the fields is what makes it obvious at a glance
    // that nothing else can survive, and it cannot be defeated by a URL shape we did not
    // anticipate. An opaque origin serialises to "null", which is not a mount worth recording.
    if (url.origin === 'null' || !url.origin) return undefined
    if (!REPORTABLE_PROTOCOL.test(url.protocol)) return undefined

    const permalink = WORDPRESS_PERMALINK_RE.test(url.search) ? url.search : ''
    const pathname = `${url.pathname}${permalink}`

    if (!pathname.startsWith('/')) return undefined
    if (url.origin.length > MAX_ORIGIN || pathname.length > MAX_PATHNAME) return undefined

    return { origin: url.origin, pathname }
  } catch {
    return undefined
  }
}

/**
 * The mount of the page the widget is on right now.
 *
 * A one-line convenience over {@link mountParts}, and the reason it exists is *when* rather than
 * what: the caller is the send site, so the URL is read at the moment the report is filed rather
 * than captured earlier and carried. A host router that rewrote the URL between the loader's probes
 * and the widget's mount is therefore reported as it finally stands.
 */
export function currentMount(prefix?: string): MountParts | undefined {
  const parts = mountParts(window.location.href)

  // In `path` routing the widget's route is part of the pathname, so the raw location names a
  // route rather than a mount. `prefix` is the subtree root the widget is mounted at, which is the
  // thing worth filing — see the argument on `announceEmbed`'s own `prefix`.
  return parts && prefix !== undefined ? { ...parts, pathname: prefix || '/' } : parts
}
