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

class StoryDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0) super(RealDate.now() + offset)
    else super(...(args as ConstructorParameters<typeof Date>))
  }

  static now() {
    return RealDate.now() + offset
  }
}

globalThis.Date = StoryDate as DateConstructor
