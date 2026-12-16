import { describe, expect, it } from 'vitest'

import * as molecules from './index'

/**
 * The interface's views import this barrel, so anything it re-exports lands in the download every
 * opened interface waits for, used or not. The components below are reached by leaf path instead,
 * and the barrel says so; this spec is the executable half (issue #96). ⚠ It is the only half —
 * the interface loads behind a lazy seam, outside the graphs `pnpm size` budgets.
 */
const LEAF_PATH_ONLY = [
  // react-share.
  'ShareContent',
  // The class page's action row, which the lazy EventDetails chunk reaches by leaf path.
  'EventActions',
  // The iCalendar builder (issue #105). This is lighter than react-share: luxon is already in the shell, so the leak would be
  // `lib/ics.ts` alone.
  'AddToCalendar',
  // The QR encoder's loader. The encoder itself is a dynamic import either way.
  'QrPoster',
]

/**
 * A denylist on purpose, not an export-surface snapshot: an allowlist would turn every unrelated
 * barrel addition into a failure in a file about bundle weight. The organisms barrel carries the
 * same rule for EventDetails and RegistrationForm, which this spec cannot assert — importing it
 * reaches Mapbox's search-js, which touches `document` at module scope.
 */
describe('molecules barrel', () => {
  it.each(LEAF_PATH_ONLY)('does not re-export %s (the interface would carry it)', (name) => {
    expect(Object.keys(molecules)).not.toContain(name)
  })

  // This is the inverse guard. If the barrel were emptied, or the import
  // above silently resolved to nothing, every assertion above would pass
  // for the wrong reason.
  it('still exports the molecules the views do use', () => {
    expect(Object.keys(molecules)).toEqual(
      expect.arrayContaining(['FallbackPanel', 'EventSummary', 'ListToolbar']),
    )
  })
})
