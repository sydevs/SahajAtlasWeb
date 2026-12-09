/**
 * Returns `url` only if it is an http(s) absolute URL, else `undefined`. This
 * guards a server-provided `webUrl` before it reaches a `<link rel="canonical">`
 * or `og:url` href: the same http(s)-only safety `SafeUrlSchema` enforces for
 * event URLs, for the plain-string region/client `webUrl`s that are not
 * zod-guarded.
 */
export const validateWebUrl = (url: string | null | undefined): string | undefined =>
  url && /^https?:/i.test(url) ? url : undefined

// A public host: labels of letters, digits and hyphens, ending in a top-level domain of two or
// more letters ("example.org", "xn--…"). `new URL` alone accepts "https://meet", a bare word,
// and Zod's own `z.regexes.domain` refuses a punycode top-level domain, and with it every .рф
// site — so this pattern stays ours.
const PUBLIC_HOST =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i

/**
 * Whether a visitor-typed value is a real website address: an absolute http(s) URL with a public
 * host name, no credentials and no spaces. Typed into a listing, anything less would publish a
 * link nobody can open.
 */
export const isWebUrl = (value: string): boolean => {
  const typed = value.trim()

  // A scheme with no `//` is a path relative to the host page, which `new URL` parses happily.
  if (!typed || /\s/.test(typed) || !/^https?:\/\//i.test(typed)) return false

  try {
    const url = new URL(typed)

    return (
      /^https?:$/.test(url.protocol) &&
      !url.username &&
      !url.password &&
      PUBLIC_HOST.test(url.hostname)
    )
  } catch {
    return false
  }
}

/**
 * The URL an event's share / calendar-export surfaces should hand out, or `undefined` when there
 * honestly is not one (issues #115, #154).
 *
 * Which wins depends on where the widget runs:
 *
 * - **On a host's page whose routing puts the route in its URL (`onHost`), the host's own URL
 *   wins.** `hrefFor(event.path)` is then a real page on the site the visitor is reading, query
 *   or path routing alike, and a code or link printed there should bring the next visitor back to
 *   that site, not hand them to whichever site owns the canonical. The canonical stands in only
 *   where that URL is unusable.
 * - **Everywhere else the canonical wins**: the standalone page, whose own URL is ours rather than
 *   a host's, and memory mode, which has no route URL at all. `event.webUrl` is the event's own
 *   public page on the owning site: indexable, it unfurls in a share sheet, and it outlives the
 *   session. The event's own widget URL stands in where there is no canonical (an unpublished or
 *   publication-gated event has a null `webUrl`).
 *
 * **`hrefFor(route)` rather than the address bar, and that is a fix rather than a refactor.**
 * Handing over `window.location.href` handed over *the drawer the sharer was standing in* — a
 * share of `/507/share`, or a half-filled registration form — which report 115 recorded and could
 * not fix while the widget's URL was a fragment. Resolving the EVENT's route removes that whole
 * class of wrongness, and it also means the answer no longer depends on when in a session it is
 * read.
 *
 * `undefined` is the point: a caller must then show no link rather than a wrong one. The canonical
 * still goes through `validateWebUrl`, so a CMS value that slipped a non-http scheme cannot reach
 * a third-party share intent.
 *
 * **Known residue, deliberately left:** the host page's own query string rides along in the
 * resolved URL, because `hrefFor` preserves it — and that string reaches the clipboard,
 * `navigator.share` and every `react-share` intent. `hostPageUrl` (`lib/report.ts`) reduces the
 * same URL to `origin + pathname` before telemetry, for the reason stated there. Sharing does NOT
 * follow suit, because the host's query is sometimes what makes the page resolve at all:
 * WordPress's default permalinks are `/?p=123`, and this whole feature exists for WordPress hosts.
 * The trade — leak a host param, or break the link on a query-routed host — is a product call.
 */
export const shareableUrl = (
  canonical: string | null | undefined,
  routeUrl: string | null | undefined,
  onHost = false,
): string | undefined =>
  onHost
    ? (validateWebUrl(routeUrl) ?? validateWebUrl(canonical))
    : (validateWebUrl(canonical) ?? validateWebUrl(routeUrl))
