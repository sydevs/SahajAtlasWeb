import type { TextField, TextVerdict } from './detect'
import type { ListingErrors, ScheduleWarnings } from './validate'
import type {
  ListingDraft,
  ListingReport,
  ListingSection,
  ListingStep,
} from '@/lib/event-submission'

import { loadScanLibraries } from './libraries'

/**
 * The add-a-class and correction flow's checks, as one black box: what stops a step, what a
 * free-text field holds that belongs elsewhere, and what in a schedule is rarely meant.
 *
 * Only this module is imported by the flow, and only for its types and `loadListingChecks`. The
 * checks themselves — the rules, the patterns, chrono-node and linkify-it — load as their own
 * chunks the first time the flow opens, so a visitor who never opens it never fetches them.
 */

export type { Issue as ListingIssue, TextField, TextVerdict } from './detect'
export type { ListingErrors, ListingField, ScheduleWarnings } from './validate'

export type ListingChecks = {
  /** What `field` holds that belongs elsewhere: errors stop the step at once, warnings never. */
  text: (field: TextField, draft: ListingDraft) => TextVerdict
  /** What stops `step`. A note step reads `report`, every other step the draft. */
  step: (
    step: ListingStep,
    draft: ListingDraft,
    base?: ListingDraft | null,
    report?: ListingReport,
  ) => ListingErrors
  /** The first step a submit would be refused at. A correction answers only for what it touched. */
  firstInvalid: (draft: ListingDraft, base?: ListingDraft | null) => ListingSection | null
  /** What stops a correction's report. */
  report: (report: ListingReport) => ListingErrors
  isEmail: (value: string) => boolean
  /** What in a schedule is allowed but rarely meant. It never stops a step. */
  schedule: (
    draft: Pick<
      ListingDraft,
      'firstDate' | 'startTime' | 'endTime' | 'customEnd' | 'repeats' | 'endsOn'
    >,
    context: { today: string; isNew: boolean },
  ) => ScheduleWarnings
}

export type ListingChecksOptions = {
  /** The visitor's interface locale: chrono-node and the weekday names read its language. */
  locale: string
  /** Words for "free of charge" in that language, translated. English's "free" is always read. */
  freeWords: string[]
}

const loaded = new Map<string, Promise<ListingChecks>>()

/** The checks for `options`, loaded once per language and word list for the page's life. */
export const loadListingChecks = (options: ListingChecksOptions): Promise<ListingChecks> => {
  const key = `${options.locale}|${options.freeWords.join(',')}`
  let checks = loaded.get(key)

  if (!checks) {
    // Side by side, so the libraries do not wait on the checks' chunk to start loading. Where
    // they fail, the checks read by pattern alone.
    checks = Promise.all([
      import('./checks'),
      loadScanLibraries(options.locale).catch(() => null),
    ]).then(([module, libraries]) => module.createListingChecks({ ...options, libraries }))
    // A failed chunk is fetched again next time rather than remembered.
    checks.catch(() => loaded.delete(key))
    loaded.set(key, checks)
  }

  return checks
}
