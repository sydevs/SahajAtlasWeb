// SahajCloud serves image URLs absolute in prod (the Cloudflare Images CDN,
// `https://imagedelivery.net/<hash>/<file>/public`) and relative in dev (`/api/images/file/<file>`)
// — and the relative form 404s against the widget's own origin. Resolve it against the SahajCloud
// ORIGIN, not the client's API baseURL `${origin}/api`, which would double the `/api` it carries.
//
// Null, rather than a throw or a raw value, for anything that will not resolve to an http(s) URL:
// an empty or misconfigured origin, or a `data:`/`javascript:` scheme. That keeps one bad image
// (or a bad env) from failing the whole event read, and stops a hostile CMS image url smuggling a
// `</script>` payload into the OG/JSON-LD metadata.
export const resolveImageUrl = (
  url: string,
  origin: string | undefined = import.meta.env.VITE_SAHAJCLOUD_URL,
): string | null => {
  try {
    const resolved = new URL(url, origin)

    return resolved.protocol === 'https:' || resolved.protocol === 'http:' ? resolved.href : null
  } catch {
    return null
  }
}
