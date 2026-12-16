/**
 * Where a framed embed sends a visitor when its frame is too small for the interface (#161).
 * **The one place the widget names another site**: a framed embed cannot expand (`position: fixed`
 * resolves against the frame), navigating in place reloads the problem, and `allow-top-navigation`
 * takes a visitor off the host's site without the host opting in. A new tab is what is left.
 *
 * ⚠ **It is a default, not a decision.** Per-region canonical ownership (SahajCloud #634) will make
 * the destination the *owner's* site; a function, not `import.meta.env` inline, keeps that one line.
 *
 * ⚠ **The link carries no route today** — an appended `?atlas=` is dropped (#252), and a link
 * advertising a route it does not honour is worse. Why, in `docs/environment.md`.
 */

/** Shipped default, and the value every misconfiguration falls back to. */
export const DEFAULT_FALLBACK_URL = 'https://wemeditate.com/map'

/**
 * The configured fallback, or the default when it is missing or not an `https:` URL.
 *
 * **Validated here rather than at the sink, because the sink fails silently and badly.** The
 * `Button` atom's href arm runs `isSafeHref` and, on refusal, renders a props-less `<span>`
 * (`atoms/Button/Button.tsx`) — a dead, unlabelled box where a framed embed's "Expand map"
 * should be. A typo'd env var would ship it, and nothing would say so.
 */
export function fallbackUrl(
  configured: string | undefined = import.meta.env.VITE_WEMEDITATE_MAP_URL,
): string {
  if (!configured) return DEFAULT_FALLBACK_URL

  try {
    // ⚠ Return the PARSED url, never `configured`. The WHATWG parser strips leading and embedded
    // ASCII tab, LF, CR and spaces before parsing, so validating one string and returning another
    // lets a value through unchecked: a leading space — the likeliest `.env` typo — parses clean
    // here and is then refused by `isSafeHref` at the sink, whose scheme test is `^`-anchored.
    const url = new URL(configured)

    return url.protocol === 'https:' ? url.toString() : DEFAULT_FALLBACK_URL
  } catch {
    return DEFAULT_FALLBACK_URL
  }
}
