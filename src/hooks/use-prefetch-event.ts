import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'

import { eventQuery } from '@/config/api'
import { useServedLocale } from '@/hooks/use-served-locale'
import { createPrefetchIntent } from '@/lib/prefetch-intent'

// This is how many of a region list's leading events to warm eagerly.
// This number is small on purpose.
// It is the touch-device counterpart to hover prefetch, since there is no pointer to trigger per-card warming.
// So it covers the few most-likely first taps, without a request burst.
const EAGER_COUNT = 3

// This delays the eager warm-up off the view's own paint.
// So it never competes with rendering the list the user is looking at.
// It uses `requestIdleCallback` where available, and a short timeout otherwise, since Safari lacks `requestIdleCallback`.
const scheduleIdle = (run: () => void): (() => void) => {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(run)

    return () => cancelIdleCallback(id)
  }

  const id = window.setTimeout(run, 200)

  return () => window.clearTimeout(id)
}

/**
 * ONE gate for the whole widget, deliberately at module scope: there is only one pointer, so only
 * one row can be dwelling at a time, and a per-card instance would hand every card its own
 * in-flight budget — a hundred rows, a hundred requests. Two widgets on one page share it too: the
 * budget is one browser's politeness toward one API, not a per-element one.
 */
const hoverIntent = createPrefetchIntent()

/**
 * The raw warm: it fills `['event', id, locale]`, so opening the event is a cache hit rather than a
 * cold `findByID` round trip. MODULE-PRIVATE — the two hooks below are the ways in, one metered and
 * one deliberately not, and an unmetered warm is not something a new caller should reach for by
 * accident.
 */
function usePrefetchEvent() {
  const queryClient = useQueryClient()
  const locale = useServedLocale()

  // This takes the global retry policy and MUST NOT override it, tempting as `retry: false` looks
  // for a speculative request: `prefetchQuery` writes its options onto the SHARED `Query` object,
  // and `useSuspenseQuery` reaches it through `fetchOptimistic`, which calls `query.fetch()` with
  // no arguments, so pinning it here disables retries for EventView's own read of every card too.
  return useCallback(
    // This returns the prefetch promise, which never rejects.
    // So callers that meter concurrency can tell when the request has actually settled.
    (id: number) => queryClient.prefetchQuery(eventQuery(id, locale)),
    [queryClient, locale],
  )
}

/**
 * Speculation is pointless while the browser says there is no network.
 * It is worse than pointless for the gate.
 * React Query's default `networkMode: 'online'` PAUSES a fetch started offline, rather than failing it.
 * So the promise never settles, the in-flight slot never returns, and two such warms would silently kill hover prefetching for the rest of the session.
 */
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * This is the hover and focus counterpart: the same warm, gated by dwell and a shared concurrency cap. See `@/lib/prefetch-intent`.
 * Wire `enter` to a card's `mouseenter` or `focus`, and `leave` to its `mouseleave` or `blur`.
 * The fetch then runs during the pointer's travel to click, for a card the viewer is actually aiming at.
 * It never runs for the hundred cards they merely swept across on the way.
 *
 * This deliberately has no per-card unmount teardown, though a card CAN unmount mid-dwell as the
 * list re-pages under a stationary cursor: the hook runs on every row up to the reveal ceiling
 * (`MAX_REVEAL` in `lib/shape/reveal.ts`, 400 rows), and a ref plus cleanup on all of them would
 * cancel at most one pending warm, since the gate holds a single timer. `leave` covers the rest.
 */
export function useHoverPrefetch() {
  const warm = usePrefetchEvent()

  return {
    enter: (id: number) => {
      if (isOffline()) return

      hoverIntent.enter(id, () => warm(id))
    },
    leave: (id: number) => hoverIntent.leave(id),
  }
}

/**
 * This eagerly warms the first few events of a list once the view is idle, the touch-device counterpart to hover prefetch.
 * It keys on the leading ids, a stable primitive, so it only re-runs when the prefetched set actually changes.
 * It cancels on unmount, so a quick drill-through does not fire stale warm-ups.
 *
 * This deliberately does NOT route through the hover gate.
 * This set is already bounded to `EAGER_COUNT`, it is not driven by pointer movement, and metering it would mean a touch device, the one that has no hover to fall back on, silently warms fewer cards than it asked for.
 */
export function usePrefetchEvents(ids: number[]) {
  const prefetch = usePrefetchEvent()
  const leading = ids.slice(0, EAGER_COUNT)
  // This depends on a stable primitive, the leading ids joined, since the array is a fresh reference each render.
  // The effect warms the captured `leading` numbers directly.
  const key = leading.join(',')

  useEffect(() => {
    if (!leading.length) return

    return scheduleIdle(() => leading.forEach((id) => void prefetch(id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands in for `leading`, a fresh array each render
  }, [key, prefetch])
}
