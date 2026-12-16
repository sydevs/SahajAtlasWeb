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
 * A 5xx is never how a MISSING file answers — `assets.not_found_handling` serves the SPA shell
 * with 200 `text/html`, reported with no waiting at all. What it does mean is a version uploaded
 * seconds ago still not serving its own assets: four chunks for about 25 seconds on PR #466, and
 * on PR #656 the whole deploy, read as 500 up to 63 seconds after the upload step returned.
 *
 * ⚠ Keep this above the WIDEST window measured, never the typical one. At 45s it sat under
 * #656's and the lane was back to depending on `retry: 2`, which is the defect this replaced.
 * It is the whole headroom, because `settling()` spends it once rather than per read.
 */
export const SETTLE_BUDGET_MS = 90_000

/** How long a settling read waits before it re-reads. */
const SETTLE_WAIT_MS = 3_000

/**
 * How long one read may take before it is abandoned: below `testTimeout - SETTLE_BUDGET_MS`, and
 * above the 0.6s slowest healthy read measured (3.2s for `embed.smoke.test.ts`'s chunk crawl).
 * ⚠ `settling()` is consulted only AFTER a read answers, so a connection accepted and never
 * answered is bounded by nothing below undici's 300s header timeout — PR #466's Smoke spent 225s.
 */
const READ_TIMEOUT_MS = 10_000

/**
 * The budget is wall clock from this module's load, not a per-read count, because what is waited
 * out belongs to the deploy's age rather than any one path. ⚠ Per read it was unbounded in
 * aggregate: 23 cases × `retry: 2` took 12 minutes to red a wholly-5xx host, past
 * `production-smoke.yml`'s then 10-minute timeout — and a cancelled job files no alert at all.
 */
const SETTLE_UNTIL = Date.now() + SETTLE_BUDGET_MS

/**
 * Whether the lane's settle budget still has time in it. ⚠ One budget per spec FILE, which is
 * vitest's `isolate` default: turn isolation off and the whole lane shares this one deadline,
 * leaving a late spec none of it.
 */
function settling() {
  return Date.now() < SETTLE_UNTIL
}

/**
 * Fetches a path on the preview, and only where a preview URL is present. `init` takes the
 * usual fetch options; `{ method: 'HEAD' }` skips the body, so an existence check does not move
 * real megabytes to read a status code. This is the raw read `fetchPreviewSettled` wraps —
 * export it again for a spec that is about the first answer.
 */
function fetchPreview(path: string, init?: RequestInit): Promise<Response> {
  // The deadline covers the body the caller reads too, since the signal outlives this call.
  // ⚠ It also costs a retry its independence: a timed-out spec leaves a module-level promise
  // PENDING rather than rejected, so no `catch` reset runs and `??=` hands every retry the same
  // stalled read — one request served all three attempts, against a stub that never answers.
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
