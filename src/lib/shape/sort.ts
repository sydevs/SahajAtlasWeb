import type { EventSlim } from '@/types'

import { DateTime } from 'luxon'

import { isOnline, isSoon, isUnverified, nextOccurrence } from './event'

// The list's one order, "recommended": a relevance score over distance, language, how soon the
// next class is, and whether it is online or unverified. It only reorders the fetched list, so it
// stays out of the filters and the URL.

function calculateOrder(event: EventSlim, language: string) {
  let order = event.distance ?? 100
  const online = isOnline(event)
  const languageCode = event.languages[0] ?? ''
  const next = nextOccurrence(event)

  if (language != languageCode) order *= 2
  if (next && isSoon(DateTime.fromJSDate(next), online)) order *= 0.5
  if (online) order *= 1.5
  // A factor, not a partition: a partition would outrank distance and language both.
  if (isUnverified(event)) order *= 1.5

  return order
}

// This uses decorate-sort-undecorate, so each event's order is computed
// once (it builds luxon DateTimes) instead of O(n·log n) times inside the
// comparator. The active language is an argument because this module stays free
// of React and i18n (`AGENTS.md`); the caller is already subscribed to it.
//
// This sorts the WHOLE matching set. That is the point of dropping the
// fetcher's nearest-50 cap (#85): sorting a pre-truncated pool ranked an arbitrary
// subset. The order of operations is filter, then sort, then segment, then slice.
// `revealRows` owns the last two steps.
export function sortEvents(events: EventSlim[], language: string): EventSlim[] {
  return events
    .map((event) => ({ event, order: calculateOrder(event, language) }))
    .sort((a, b) => a.order - b.order)
    .map(({ event }) => event)
}
