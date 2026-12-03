import type { ListingReport } from './draft'

// A module of its own: the eager store seeds its draft with this, and importing `draft.ts` for
// one literal would put the rest of it in every page's bundle.
export const EMPTY_REPORT: ListingReport = {
  stopped: false,
  lastClass: '',
  stoppedNote: '',
  nobodyOn: null,
  nobodyNote: '',
  other: null,
}
