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
 * honestly is not one (issues #115, #154). The canonical (`event.webUrl`) wins, except on a host's
 * own page (`hostPage`), where the route's URL there does; each stands in for the other where it is
 * missing or not http(s), and `undefined` is the point — a caller shows no link, not a wrong one.
 * It resolves the EVENT's route, not the address bar, which handed over the sharer's own drawer.
 *
 * **Known residue, deliberately left:** the host page's own query string rides along, because
 * `hrefFor` preserves it. `hostPageUrl` (`lib/report.ts`) strips it before telemetry; sharing does
 * not, because WordPress's default permalinks are `/?p=123` and this feature exists for them.
 */
export const shareableUrl = (
  canonical: string | null | undefined,
  routeUrl: string | null | undefined,
  { hostPage = false }: { hostPage?: boolean } = {},
): string | undefined =>
  hostPage
    ? (validateWebUrl(routeUrl) ?? validateWebUrl(canonical))
    : (validateWebUrl(canonical) ?? validateWebUrl(routeUrl))
