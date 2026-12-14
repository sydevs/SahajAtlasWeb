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
 * How long this lane waits out a 5xx before it reports the status.
 *
 * A 5xx is never how a MISSING file answers: `assets.not_found_handling` serves the SPA
 * shell with 200 `text/html`, which each spec's own body or content-type check reports with
 * no waiting at all. What a 5xx does mean is a version uploaded seconds ago that has not
 * finished serving its own assets — four chunks for about 25 seconds on PR #466, and on
 * PR #656 the whole deploy, read as 500 up to 63 seconds after the upload step returned.
 * The lane's own `retry: 2` cannot buy that time, because each retry reads from scratch and
 * so races the same window again.
 *
 * ⚠ Keep `SETTLE_BUDGET_MS` above the WIDEST window measured, never the typical one. At 45s
 * it sat under #656's and the lane was back to depending on the retry, which is the defect
 * this replaced. It is the whole headroom, because `settling()` spends it once rather than
 * per read.
 */
export const SETTLE_BUDGET_MS = 90_000

/** How long a settling read waits before it re-reads. */
const SETTLE_WAIT_MS = 3_000

/**
 * How long one read may take before it is abandoned.
 *
 * ⚠ `settling()` is consulted only AFTER a read answers, so a connection that is accepted
 * and never answered is bounded by nothing below undici's 300s header timeout. `testTimeout`
 * ends the spec instead, naming neither the status nor the budget — PR #466's Smoke spent
 * 225s that way, three retries of one stalled asset read, each a bare "Test timed out".
 *
 * ⚠ It also costs the retries their independence, which is the defect `fetchGraph`'s reset
 * exists to prevent. A timed-out spec leaves a module-level promise PENDING rather than
 * rejected, so no `catch` reset runs and `??=` hands every retry the same stalled read: one
 * request served all three attempts, measured against a stub that never answers.
 *
 * Keep it below `testTimeout - SETTLE_BUDGET_MS`, so a read starting as the budget runs out
 * still throws inside the spec. The slowest healthy read measured on a preview is 0.6s, and
 * `embed.smoke.test.ts`'s whole chunk crawl 3.2s.
 */
const READ_TIMEOUT_MS = 10_000

/**
 * The budget is wall clock from this module's load, not a per-read count, because what is
 * being waited out belongs to the deploy's age rather than to any one path.
 *
 * ⚠ Per read it was unbounded in aggregate: 23 cases × `retry: 2` each starting a fresh
 * budget took 12 minutes to red a wholly-5xx host, past the 10-minute `timeout-minutes`
 * `production-smoke.yml` had then. A cancelled job is neither failure nor success, so its
 * alert step files no `production-red` issue at all — a slow red that reports nothing, where
 * the lane used to red in a second. Each spec file gets its own module instance, so this
 * bounds the settling at one budget per file, retries included, and the files run in
 * parallel.
 *
 * ⚠ That per-file bound is vitest's `isolate` default. Turn isolation off and the whole
 * lane shares this one deadline, leaving a late spec none of it — the defect above, back
 * silently.
 */
const SETTLE_UNTIL = Date.now() + SETTLE_BUDGET_MS

/** Whether the lane's settle budget still has time in it. */
function settling() {
  return Date.now() < SETTLE_UNTIL
}

/**
 * Fetches a path on the preview. Call this only when a preview URL is present.
 *
 * `init` takes the usual fetch options. Pass `{ method: 'HEAD' }` for an existence
 * check. A HEAD request skips the body, so it does not move real megabytes just to
 * read a status code.
 *
 * The raw read `fetchPreviewSettled` wraps. Export it for a spec that is about the first
 * answer; everything else wants `fetchPreviewSettled`.
 */
function fetchPreview(path: string, init?: RequestInit): Promise<Response> {
  // The deadline covers the body the caller reads too, since the signal outlives this call.
  const deadline = AbortSignal.timeout(READ_TIMEOUT_MS)

  return fetch(`${PREVIEW_URL}${path}`, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline,
  })
}

/**
 * Fetches a path on the preview, re-reading a 5xx or a thrown fetch while the budget above
 * holds. A dropped connection waits with the 5xx: one of #466's twelve later reads was
 * exactly that, not a 500. So does a read abandoned at `READ_TIMEOUT_MS`, which is how a
 * stall reaches this loop at all rather than running the spec out of time.
 *
 * On a spent budget it hands back the 5xx it got, so the spec fails on its own assertion
 * rather than on a wait. Several callers assert a content type instead of a status, which
 * would then name neither the status nor the budget, so that answer is logged.
 * A thrown fetch has no answer to hand back and rethrows.
 */
export async function fetchPreviewSettled(path: string, init?: RequestInit): Promise<Response> {
  for (;;) {
    try {
      const res = await fetchPreview(path, init)

      if (res.status < 500) return res

      if (!settling()) {
        console.error(`preview still ${res.status} after the settle budget: ${path}`)

        return res
      }

      // undici holds the connection until the body is read or cancelled, and a 5xx body is
      // about to be dropped.
      await res.body?.cancel().catch(() => {})
    } catch (err) {
      if (!settling()) throw err
    }

    await wait(SETTLE_WAIT_MS)
  }
}
