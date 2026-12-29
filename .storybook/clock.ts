/**
 * Every example starts from one fixed moment, and the clock then runs on from it. So a page shows
 * the same dates on any day, while "today", "running" and "upcoming" stay three states and
 * nothing that ticks is frozen (sydevs/SahajCloud#902).
 *
 * ⚠ Imported FIRST in `preview.tsx`: `src/mocks/events.ts` reads the clock when it is imported,
 * and a fixture loaded before this would keep the real date. ⚠ Shifted, never stopped: a frozen
 * clock would freeze `use-event-display`'s minute bucket with it.
 */

/** Monday 15 June 2026, 10:00 in London: a month with five full weeks to draw classes in. */
const STORY_START = Date.UTC(2026, 5, 15, 9, 0, 0)

const RealDate = Date
const offset = STORY_START - RealDate.now()

// A Proxy, not a subclass: `Date()` called without `new` must still answer with a string, and a
// class constructor throws on a bare call.
globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) =>
    args.length === 0
      ? new target(target.now() + offset)
      : (Reflect.construct(target, args, newTarget) as Date),
  apply: () => new RealDate(RealDate.now() + offset).toString(),
  get: (target, key, receiver) =>
    key === 'now' ? () => target.now() + offset : (Reflect.get(target, key, receiver) as unknown),
})
