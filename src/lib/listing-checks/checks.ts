import type { ListingChecks, ListingChecksOptions } from '.'
import type { ScanLibraries } from './detect'

import { createScanner, loadScanLibraries, textVerdict } from './detect'
import { firstInvalidStep, isEmail, reportErrors, scheduleWarnings, stepErrors } from './validate'

/**
 * The checks, built synchronously from what is already loaded: `libraries` widen what the scanner
 * sees, and without them it reads by pattern alone.
 */
export const createListingChecks = ({
  locale,
  freeWords,
  libraries = null,
}: ListingChecksOptions & { libraries?: ScanLibraries | null }): ListingChecks => {
  const scan = createScanner({ locale, freeWords, libraries })
  const verdict: ListingChecks['text'] = (field, draft) =>
    textVerdict(field, draft[field], scan, draft)

  return {
    text: verdict,
    step: (step, draft, base, report) =>
      step === 'note'
        ? report
          ? reportErrors(report)
          : {}
        : stepErrors(step, draft, base, (field) => verdict(field, draft)),
    firstInvalid: (draft, base) => firstInvalidStep(draft, verdict, base),
    report: reportErrors,
    isEmail,
    schedule: scheduleWarnings,
  }
}

/** The checks with chrono-node and linkify-it loaded, or by pattern alone where they fail to. */
export const loadChecks = async (options: ListingChecksOptions): Promise<ListingChecks> =>
  createListingChecks({
    ...options,
    libraries: await loadScanLibraries(options.locale).catch(() => null),
  })
