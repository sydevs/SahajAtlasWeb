import { describe, expect, it } from 'vitest'
import { DateTime } from 'luxon'

import { byDistance, sortEvents } from '@/lib/shape'
import { mockEventSlim } from '@/mocks/events'
import { EventSlim } from '@/types'

describe('byDistance', () => {
  it('orders ascending with placeless/online (no distance) last', () => {
    const near = { distance: 1 }
    const far = { distance: 10 }
    const placeless = {}

    expect([far, placeless, near].sort(byDistance)).toEqual([near, far, placeless])
  })

  it('compares two placeless events equal (NaN-safe)', () => {
    expect(byDistance({}, {})).toBe(0)
  })
})

// The language is an argument, so nothing here mocks `@/config/i18n` (#222). Each case
// overrides only the field whose factor it isolates, and the rest cancel.
const at = (id: number, distance: number, extra: Partial<EventSlim> = {}): EventSlim => ({
  ...mockEventSlim,
  id,
  distance,
  ...extra,
})

const ids = (events: EventSlim[]) => events.map((event) => event.id)
const ranked = (events: EventSlim[]) => ids(sortEvents(events, 'en'))

/**
 * `nextOccurrence` reads `upcomingDates[0]` and nothing else (`./event`), so the rest of
 * the schedule is left off deliberately — `firstDate` is the one other field
 * `EventScheduleSchema` requires.
 */
const dueIn = (hours: number): Partial<EventSlim> => {
  const next = DateTime.now().plus({ hours }).toJSDate()

  return { schedule: { firstDate: next, upcomingDates: [next] } }
}

/** Past every "starting soon" window: offline's is a week, online's is an hour. */
const LATER = dueIn(24 * 14)

describe('sortEvents', () => {
  // The pair is otherwise identical, so the stage is the only thing that can separate
  // them. Equal distance also keeps the assertion off the distance base it multiplies.
  it('ranks an unverified listing below an identical verified one', () => {
    const events = [
      at(1, 5, { verificationStage: 'unverified' }),
      at(2, 5, { verificationStage: 'verified' }),
    ]

    expect(ranked(events)).toEqual([2, 1])
  })

  // The factor composes, it does not override: a much nearer unverified listing still
  // beats a distant verified one. A partition would invert this, which is what the
  // reviewer ruled out.
  it('still lets distance decide when the gap is large', () => {
    const events = [
      at(1, 40, { verificationStage: 'verified' }),
      at(2, 2, { verificationStage: 'unverified' }),
    ]

    expect(ranked(events)).toEqual([2, 1])
  })

  // ⚠ Neither listing counts as starting soon, or the soon factor would land on one of
  // them and this would pass with the online weight gone.
  it('ranks an online listing below an identical in-person one', () => {
    const events = [at(1, 5, { eventType: 'online', ...LATER }), at(2, 5, LATER)]

    expect(ranked(events)).toEqual([2, 1])
  })

  // The nearer-in-time listing is second in the input on purpose: drop the soon factor
  // and the two scores tie, so a stable sort returns the input order instead.
  it('ranks a listing starting soon above an identical one further out', () => {
    const events = [at(1, 5, LATER), at(2, 5, dueIn(48))]

    expect(ranked(events)).toEqual([2, 1])
  })

  // ⚠ Both assertions are needed. The nearer event is the mismatched one, so dropping the
  // penalty flips the first; the second proves the penalty follows the argument rather
  // than a language baked in.
  it('penalises the event whose language is not the active one', () => {
    const events = [at(1, 30), at(2, 20, { languages: ['de'] })]

    expect(ranked(events)).toEqual([1, 2])
    expect(ids(sortEvents(events, 'de'))).toEqual([2, 1])
  })

  // ⚠ The parameter is a base subtag, and an event's language is always an ISO 639-1 code, so a
  // regional tag matches nothing: the penalty lands on every event, cancels out, and distance
  // decides alone. That silent language-blindness was #223, not a visibly wrong order. Both
  // assertions are needed — the second is the same set under the base subtag, and only the pair
  // shows the tag shape changing the ranking rather than the fixtures.
  it('matches no event on a regional tag, leaving distance to decide alone', () => {
    const events = [at(1, 30, { languages: ['pt'] }), at(2, 20, { languages: ['de'] })]

    expect(ids(sortEvents(events, 'pt-BR'))).toEqual([2, 1])
    expect(ids(sortEvents(events, 'pt'))).toEqual([1, 2])
  })
})
