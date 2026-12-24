import { QueryClient } from '@tanstack/react-query'

import { classifyError } from '@/lib/report'

// ── Freshness windows ───────────────────────────────────────────────────────────

/**
 * The floor under every query that does not name its own window — a floor, not a policy; the
 * caches that know their own cadence override it below.
 *
 * React Query's default is 0, so every mount refetches in the background even when the data landed
 * a moment ago. Two costs: the hover prefetch warms a detail and the view's own mount immediately
 * re-requests the same id, and the drawer stack remounts a view on every navigation, so moving
 * back and forth costs a fresh round trip each way. Half a minute sits inside "the same
 * interaction" and outside "this might have changed."
 */
export const DEFAULT_STALE_TIME = 30 * 1000

// The geojson feed is map-wide, and it changes rarely.
// This treats it as fresh for a few minutes.
// So the map and the hierarchy fetchers share a single fetch and parse.
export const GEOJSON_STALE_TIME = 5 * 60 * 1000

// The wholesale region tree changes on a slower cadence than events. Regions are added rarely.
// This keeps it fresh far longer.
// So navigation never re-reads `/regions` within a session, the whole point of caching it once.
export const REGIONS_STALE_TIME = 30 * 60 * 1000

/**
 * The derived results list stays fresh for exactly as long as the feed it derives FROM.
 *
 * `getEvents` issues no request of its own.
 * It reads the already-cached `['geojson', locale]` entry, and re-runs the full-feed filter, a per-event zod parse, and a distance sort over the survivors.
 * Recomputing that more often than the feed can change is work with no possible new answer.
 * So this deliberately reuses `GEOJSON_STALE_TIME`, rather than choosing an independent number.
 * At worst, the two windows fall out of phase, and the list trails the feed by up to one window.
 * For a feed of scheduled classes, that gap is nothing, and the next navigation past the window closes it.
 *
 * @alias
 */
export const EVENTS_STALE_TIME = GEOJSON_STALE_TIME

// ── Retention windows ───────────────────────────────────────────────────────────

/**
 * How long the WHOLESALE caches survive with nothing observing them. `['regions', locale]` and
 * `['geojson', locale]` are the fetch-once spine the rest of the data layer assumes.
 *
 * React Query's default `gcTime` is 5 minutes from the last observer's unmount, shorter than
 * `REGIONS_STALE_TIME`, so the region tree could be evicted while still nominally fresh and
 * "cached once per session" would become "re-downloaded after every idle gap" — worst where it is
 * least visible, since a `map=false` embed holds no observer on the feed at all.
 *
 * An hour outlives any idle gap within one page view, at one region tree plus one feed per locale.
 */
export const WHOLESALE_GC_TIME = 60 * 60 * 1000

/**
 * A shorter leash than the wholesale caches, because this one GROWS with use: one entry per
 * quantized center, filter set and locale the session visits, each with its own parsed copy.
 *
 * The floor is `EVENTS_STALE_TIME` — anything less evicts entries while still fresh and makes the
 * stale window unobservable. The doubling buys the STALE half: `useSuspenseQuery` re-paints
 * instantly from a stale entry and revalidates behind it, but SUSPENDS when the entry is gone, so
 * retention past staleness is the difference between a repaint and a spinner on a drawer the
 * viewer left ten minutes ago.
 */
export const EVENTS_GC_TIME = 2 * EVENTS_STALE_TIME

// ── Retry pressure ──────────────────────────────────────────────────────────────

/**
 * This is how many extra attempts a failed read gets.
 *
 * React Query's default is 3.
 * That default is the wrong shape for a widget embedded on pages we do not own, at whatever traffic those pages carry.
 * Every client would quadruple its request count against SahajCloud during precisely the outage that made the first request fail.
 * One retry still absorbs the dropped packet or cold-start blip that automatic retries exist for.
 * Past that, the error boundary shows a "Try again" button, through `ERROR_POLICY`.
 * So further attempts become a decision one viewer makes, rather than one every client makes simultaneously.
 */
export const MAX_QUERY_RETRIES = 1

/** This is a ceiling on the backoff. A retry can never sit on a spinner for React Query's default 30s. */
export const MAX_RETRY_DELAY = 4000

/**
 * Whether a failed query is worth retrying. Pure, and exported so its spec can pin it.
 * `failureCount` is 0 on the first failure, so `< MAX_QUERY_RETRIES` allows that many extra tries.
 *
 * Never a 4xx: the server answered and will answer the same way, and a 429 is it asking for LESS
 * traffic. The raw `status` is read because `classifyError` maps only some — 400, 409, 422 and 429
 * fall through to `unknown`, right for the screen's wording and wrong for retrying. `atlasError`
 * throws carry no status, and `offline` stays retryable because `networkMode: 'online'` pauses it.
 *
 * **The kind list mirrors `ERROR_POLICY`'s `retry` column** — one judgement stated twice, so a new
 * kind changes both. Unifying them needs a `RETRYABLE_KINDS` in `lib/report.ts` both import.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false

  try {
    const status = (error as { status?: unknown } | null | undefined)?.status

    if (typeof status === 'number' && status >= 400 && status < 500) {
      // 408, Request Timeout, and 425, Too Early, are the two 4xx codes that describe a moment, not a verdict.
      // The request never really got a hearing, so a second one is not the same request again.
      // Everything else in the range is an answer.
      return status === 408 || status === 425
    }

    const kind = classifyError(error)

    return kind !== 'not-found' && kind !== 'config'
  } catch {
    // This is guarded for the same reason `classifyError` is.
    // This function runs inside the retryer, on whatever a third party rejected with.
    // A throwing `status` getter must not escape into React Query's internals.
    // This does not retry an unreadable failure. There is no way to tell whether a second attempt would be anything but more load.
    return false
  }
}

/**
 * This is how long to wait before that retry: exponential, capped, and jittered.
 * This function is pure, since the randomness is injected, so the spec can pin it.
 *
 * The jitter matters more than the curve, at one retry.
 * When SahajCloud comes back after an outage, every embedded widget that failed at the same instant would otherwise retry at the same instant.
 * The recovering API's reward for coming back would then be a synchronized second wave.
 * Spreading each client's wait across the back half of its window smears that wave instead.
 */
export function retryDelayFor(failureCount: number, random: () => number = Math.random): number {
  const backoff = Math.min(1000 * 2 ** failureCount, MAX_RETRY_DELAY)

  return Math.round(backoff * (0.5 + random() * 0.5))
}

// This is one QueryClient, shared between the React tree, `providers.tsx`, and the data layer, `config/api`.
// The hierarchy fetchers read the already-loaded geojson feed from this cache.
// This avoids re-fetching and re-parsing it on every navigation. See `loadGeojson` in `fetch.ts`.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: DEFAULT_STALE_TIME,
      retry: shouldRetryQuery,
      // This wraps the function, instead of passing it by reference.
      // React Query calls this as `retryDelay(failureCount, error)`.
      // The helper's second parameter is the injected RNG its spec pins.
      // Handed an Error instead, it would throw inside the retryer.
      retryDelay: (failureCount) => retryDelayFor(failureCount),
    },
    mutations: {
      // Explicit even though it matches React Query's default: a `retry` on `queries` above must
      // never be assumed to cover mutations, and every mutation here is unsafe to repeat. Since
      // sydevs/SahajCloud#1092 a re-sent registration folds into the row this app already created,
      // clearing its screening verdict and re-sending the confirmation; a report replays its token.
      retry: 0,
      // React Query's default, `'online'`, PAUSES a mutation fired while the browser reports itself offline.
      // It makes no request and calls no `onError`, so the form spins with nothing to say.
      // It then sends by itself on the `online` event, after the visitor may have left or sent a second one.
      // `'always'` makes the attempt and lets it fail, which is the state each form's failure copy describes.
      networkMode: 'always',
    },
  },
})
