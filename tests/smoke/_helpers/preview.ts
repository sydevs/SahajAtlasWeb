// Shared helpers for smoke specs that read a deployed preview over the network.
//
// CI sets PREVIEW_URL to the address its own publish step returned (#282), pinned to the
// version just uploaded. PREVIEW_URL is empty on a local run, on a forked PR with no
// secrets, and on a merge-queue entry. In that case, specs skip instead of failing — the
// JOB is what makes a missing preview loud, not the spec. Guard each spec with
// `test.skipIf(skipWithoutPreview)`, and call fetchPreview only inside the guard.

import { setTimeout as wait } from 'node:timers/promises'

/** The base URL of the preview to test. The build removes any trailing slash. */
export const PREVIEW_URL = process.env.PREVIEW_URL?.replace(/\/$/, '')

/** True when no preview URL is available. Pass this to `test.skipIf(...)`. */
export const skipWithoutPreview = !PREVIEW_URL

/**
 * How long a read of the preview waits out a 5xx before it reports the status.
 *
 * A 5xx is never how a MISSING file answers: `assets.not_found_handling` serves the SPA
 * shell with 200 `text/html`, which each spec's own body or content-type check reports with
 * no waiting at all. What a 5xx does mean is a version uploaded seconds ago that has not
 * finished serving its own assets — measured on PR #466, where four chunks answered 500 for
 * about 25 seconds and 200 after. The lane's own `retry: 2` cannot buy that time, because
 * each retry reads from scratch and so races the same window again.
 *
 * ⚠ Keep `SETTLE_ROUNDS` × `SETTLE_WAIT_MS` above that window. Under it the lane is back to
 * depending on the retry, which is the defect this replaced.
 *
 * ⚠ `vitest.smoke.config.ts`'s `testTimeout` must stay above that product, or a path that
 * 5xx's past the budget times the spec out instead of letting it name the status.
 */
export const SETTLE_ROUNDS = 10
export const SETTLE_WAIT_MS = 3_000

/**
 * Fetches a path on the preview. Call this only when a preview URL is present.
 *
 * `init` takes the usual fetch options. Pass `{ method: 'HEAD' }` for an existence
 * check. A HEAD request skips the body, so it does not move real megabytes just to
 * read a status code.
 *
 * This is the raw read: the first answer, whatever it is. Reach for `fetchPreviewSettled`
 * unless the spec is specifically about that first answer.
 */
export function fetchPreview(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${PREVIEW_URL}${path}`, init)
}

/**
 * Fetches a path on the preview, waiting out a settling edge for the budget above.
 *
 * Returns the last answer rather than throwing on the budget, so a path that 5xx's for ever
 * still fails its spec on the status it gave. A thrown fetch waits with the 5xx: one of
 * #466's twelve later reads was a dropped connection, not a 500.
 *
 * A read of several paths does not belong here — re-read them in one round so they share a
 * wait, as `embed.smoke.test.ts`'s crawl does.
 */
export async function fetchPreviewSettled(path: string, init?: RequestInit): Promise<Response> {
  for (let round = 0; ; round += 1) {
    const last = round >= SETTLE_ROUNDS

    try {
      const res = await fetchPreview(path, init)

      if (res.status < 500 || last) return res
    } catch (err) {
      if (last) throw err
    }

    await wait(SETTLE_WAIT_MS)
  }
}
