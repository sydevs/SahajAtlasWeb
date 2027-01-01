/**
 * What the loader can work out about the page it landed on: a pure function over signals the
 * caller measured, so the whole decision is testable in the node lane with no DOM (#149).
 *
 * **Why the loader observes, instead of being told.** The client records carry a hand-maintained
 * `embed_type` that is wrong in the field — `sahajayoga.at` is recorded as `script` while serving
 * an `<iframe>`. Metadata a person keeps in step with a website they do not run goes stale
 * silently, and every downstream decision inherits it, above all what can carry a canonical URL.
 *
 * **The result is a record, never a gate**, and never waits on the server's copy: a round trip
 * before render would cost every embed. It is evidence for a human (`src/lib/embed-report/`).
 */
import type { RoutingMode } from './config'

export type DetectionSignals = {
  /** `window.self === window.top`. False inside a platform sandbox (Wix/Weebly HTML embeds). */
  topLevel: boolean
  /** A no-op `replaceState` succeeded — false in a sandboxed or `file://` document. */
  urlWritable: boolean
  /** A written query param survived the host router. Only meaningful under query routing. */
  paramPersisted: boolean
}

/**
 * How the widget renders: in the host's own document, or inside a frame. **This uses `inline`, not
 * the `component` name it shipped with** (#153): `EMBED_MODES` belongs to SahajCloud — defined in
 * its `embedMetadata.ts`, published at `/api/docs`, validating both the report body and the stored
 * column — so only our spelling can change without moving a deployed contract.
 */
type EmbedMode = 'inline' | 'iframe'

export type EmbedFingerprint = DetectionSignals & {
  mode: EmbedMode
  routing: RoutingMode
  /**
   * Whether a canonical URL pointed at this mount would actually restore the view — deliberately
   * **not** the same question as "does the widget work here". A cross-origin frame renders
   * perfectly well and is still worthless as a canonical: the indexable document is the host's,
   * this code cannot write its head, and the `?atlas=` on its URL never reaches this widget.
   */
  canonicalViable: boolean
}

/**
 * Reduce measured signals to the fingerprint that gets acted on and reported.
 *
 * The routing modes fail differently, so this asks each one a different question. Query routing
 * needs the parameter to survive the host's router, measured rather than assumed, because a host
 * SPA that rewrites the URL on boot would silently swallow it.
 *
 * **Path routing is not fully answerable from here, and this says so rather than guessing.** It
 * needs the host's server to serve the widget's routes under a prefix — a server fact no
 * client-side probe can see, since a page that renders looks like both a correct setup and a
 * soft-404. So this reports only the client half; the client record decides the other.
 */
export function fingerprint(signals: DetectionSignals, routing: RoutingMode): EmbedFingerprint {
  const mode: EmbedMode = signals.topLevel ? 'inline' : 'iframe'

  return {
    ...signals,
    mode,
    routing,
    // ⚠ **All three are MEASUREMENTS, and the `routing === 'path'` exemption the third once had
    // stays off, permanently.** This runs in the LOADER, from `config.routing` alone, while whether
    // path routing is honoured depends on a prefix that arrives much later — so `path` here is a
    // REQUEST, not a finding, and exempting one let a query-routed mount claim to be canonical.
    canonicalViable: signals.topLevel && signals.urlWritable && signals.paramPersisted,
  }
}
