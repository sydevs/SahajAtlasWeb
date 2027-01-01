/**
 * The readiness marker — how a server-side verifier can tell this embed actually booted (#153).
 *
 * **Be precise: it detects a *broken* embed, not a *forged* one.** It carries no nonce and no
 * signature, and every field comes from an API the host page can patch — the trust boundary is
 * `allowedDomains`, server-side. What it adds is an embed installed and *not working*, which the
 * report cannot reveal, being sent by the same widget whose health is in question.
 *
 * **A DOM attribute, not a `postMessage`**: Browser Rendering hands back DOM with no channel to
 * listen on, and an injected listener would race the widget's boot and fail *healthy* sites. It
 * goes on `<html>`, a deliberate exception to `lib/scope.ts`.
 */
import type { Fit, MountAttestation, ReadinessMarker } from '@/types/readiness'

/** The attribute SahajCloud's verifier reads. Changing it is a cross-repo break. */
export const READY_ATTR = 'data-sahaj-atlas-ready'

/**
 * The marker's contract version, stored by the verifier as `widgetVersion`.
 *
 * A number rather than a string because SahajCloud's `VerifiedEmbed` schema types it as one. It
 * versions *this JSON's shape*, not the widget release: bump it when a field is added, removed or
 * changes meaning, so a verifier meeting an older embed can tell which fields it may trust rather
 * than inferring it from what happens to be present.
 */
export const READY_CONTRACT_VERSION = 4

/**
 * ⚠ **`undefined` leaves the key off, and that is load-bearing.** The verifier waits for
 * `tooSmall` to appear, so a key present with `null` says "has room" about a box that may never
 * have been measured (#581). Only a measurement reaches the second branch.
 */
export function readinessMarker(marker: MountAttestation, tooSmall?: Fit): ReadinessMarker {
  return tooSmall === undefined
    ? { v: READY_CONTRACT_VERSION, ...marker }
    : { v: READY_CONTRACT_VERSION, ...marker, tooSmall }
}

// The mount is attested once, by the entry; the fit is measured later and changes with the box,
// by the inline view. Each writes its own half, so the marker carries both once both are known.
let attested: MountAttestation | null = null
let fit: Fit | undefined

function write(): void {
  if (!attested) return

  try {
    document.documentElement.setAttribute(
      READY_ATTR,
      JSON.stringify(readinessMarker(attested, fit)),
    )
  } catch {
    // A marker we could not write is a verification that comes back inconclusive, which is the
    // honest outcome — and never a reason to take the widget down with it.
  }
}

/**
 * Publish the marker on the host document.
 *
 * **Only ever call this once the widget has genuinely mounted and rendered.** A marker written on
 * script load attests to nothing — it would go up on a page whose widget then failed to boot, and
 * turn verification into theatre. The one caller (`./announce.ts`) runs from `App`'s mount
 * effect, after React has committed the widget's DOM.
 *
 * Guarded like every other read of a document we do not own: a host may have frozen the element or
 * be serving something exotic, and a diagnostic must never break the thing it is diagnosing.
 */
export function publishReadiness(marker: MountAttestation): void {
  attested = marker
  write()
}

/**
 * Record whether the widget fits its box, on the marker if one is up and on the next one if not.
 * The inline view calls it once measured and as its box crosses the floor, never per resize, and
 * with `undefined` when it unmounts, since nothing measures the box then.
 */
export function publishFit(tooSmall: Fit | undefined): void {
  fit = tooSmall
  write()
}

/**
 * Take the marker down again.
 *
 * This closes both ways to attest to nothing that arrive *after* publishing. A host SPA that
 * unmounts the widget on a route change would otherwise leave an attestation standing over a page
 * with no embed. And a widget that boots and then **fails** — a host CSP missing the API origin, a
 * rejected key — renders the "could not be loaded" rung with the marker still up, so the verifier
 * would adopt that page as a region's canonical URL on the strength of a React commit. So the two
 * boundaries that replace the entire widget with an error screen call this (`App.tsx`), and the
 * marker means "mounted, and not currently broken".
 */
export function clearReadiness(): void {
  attested = null

  try {
    document.documentElement.removeAttribute(READY_ATTR)
  } catch {
    // As above.
  }
}
