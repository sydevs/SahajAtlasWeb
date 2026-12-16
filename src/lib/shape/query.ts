/**
 * Editing ONE parameter on a host page's query string, leaving every other pair byte-identical.
 * **Every parameter the widget writes to a host's URL goes through here**: their own pairs, the
 * one it writes (`atlas`) and the one it removes (`feedback`). ⚠ **`URLSearchParams.set()` and
 * `.delete()` are the obvious answer and they are wrong** — they re-serialize the WHOLE query,
 * undoing `routeToParam`'s restoration of `/` and `,` and rewriting a host's `keep=a%20b` to
 * `keep=a+b`. So every edit is surgical: split the raw query on `&`, change only the pairs we
 * claim, rejoin. Assigning that back through `URL.search` is safe where `searchParams` is not —
 * its percent-encode set covers only C0 controls, space, `"`, `#`, `<`, `>` and `'`.
 */

// ⚠ `src/loader/` must NOT import this. Its one `searchParams.set` stays hand-rolled: a value
// import across that seam makes a module reachable from both entries, and `pnpm size` fails the
// build for it (see `src/loader/literals.ts`). The loader writes a probe parameter onto a URL it
// throws away, so it has nothing to protect anyway.

/**
 * The name half of a raw `a=b` pair, percent-decoded so `%66eedback` compares equal to `feedback`.
 *
 * Decoding matters because the READERS go through `URLSearchParams`, which decodes names — so a
 * link written with an encoded name would be read and then never cleaned up.
 */
function pairName(pair: string): string {
  const raw = pair.split('=')[0]

  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '))
  } catch {
    // A malformed `%` escape is not a name we claim. Compare the raw form instead of throwing:
    // this runs over a host's query string, which we do not control.
    return raw
  }
}

/** The raw `a=b` pairs of a query string, with the leading `?` and any empty pairs dropped. */
function pairsOf(search: string): string[] {
  const raw = search.startsWith('?') ? search.slice(1) : search

  return raw === '' ? [] : raw.split('&').filter((pair) => pair !== '')
}

/** `?`-prefixed, or `''` when nothing survived — the shape `URL.search` itself uses. */
function joinPairs(pairs: string[]): string {
  return pairs.length === 0 ? '' : `?${pairs.join('&')}`
}

/**
 * A value encoded for the query, keeping `/` and `,` readable. Both are legal unencoded in a query
 * component (RFC 3986: `query = *( pchar / "/" / "?" )`) and neither can be confused with the `&`
 * and `=` that separate pairs, so restoring them cannot change how the pair parses.
 *
 * `?` is deliberately **left** encoded. It is legal too, but a raw one inside a value makes it
 * ambiguous at a glance whether a nested query belongs to the widget or to the host.
 *
 * This is the one definition: `routeToParam` (`routing.ts`) is the route-shaped name for it and
 * delegates here, so `?atlas=`'s encoding and every other parameter's cannot drift apart.
 */
export function encodeParamValue(value: string): string {
  return encodeURIComponent(value).replace(/%2F/g, '/').replace(/%2C/g, ',')
}

/**
 * `search` with every pair named in `names` removed, and **every other pair left byte-identical**.
 *
 * Removes each name wherever it appears, including a repeat. A name that merely CONTAINS one of
 * `names` (`user_feedback`) is not a match — the comparison is on the whole decoded name.
 */
export function searchWithout(search: string, ...names: string[]): string {
  return joinPairs(pairsOf(search).filter((pair) => !names.includes(pairName(pair))))
}

/**
 * `search` with `name` set to `value`, and **every other pair left byte-identical**.
 *
 * Replaces the parameter **in place** where it already exists, so a repeated write (the route
 * changing twice) does not shuffle the host's URL. A repeat of the same name collapses to
 * the one we wrote, as `URLSearchParams.set` would. Appends at the end where it is new.
 */
export function searchWith(search: string, name: string, value: string): string {
  const written = `${encodeParamValue(name)}=${encodeParamValue(value)}`
  const pairs = pairsOf(search)
  const at = pairs.findIndex((pair) => pairName(pair) === name)

  if (at === -1) return joinPairs([...pairs, written])

  return joinPairs(
    pairs
      .map((pair, index) => (index === at ? written : pair))
      .filter((pair, index) => index === at || pairName(pair) !== name),
  )
}
