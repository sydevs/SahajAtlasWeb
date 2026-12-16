/**
 * Live preview: the vocabulary and the session state every half shares, the one module both
 * graphs reach, spelled the way WeMeditateWeb's `lib/live-preview/` spells it.
 *
 * ⚠ **The line is STATE versus BEHAVIOUR, not the file count.** Nothing here acts: even the pure
 * URL reader lives in `boot.ts`, since a module in a shared chunk is carried whole.
 *
 * ⚠ **A NAME is behaviour too** (#217), so the credential's header is in `request.ts`; the session
 * below holds only an erased-type REFERENCE to its decorator.
 *
 * ⚠ **`token.ts`, `request.ts` and `boot.ts` are standalone-only**, asserted by
 * `Widget.standalone.test.ts`: rewriting `window.location` inside a host page rewrites the HOST's.
 */

/**
 * The query parameter carrying the token. Matches WeMeditateWeb's spelling, and
 * SahajCloud's `livePreviewUrl`, which puts it on every preview URL it composes.
 */
export const LIVE_PREVIEW_PARAM = 'live-preview'

/**
 * The one collection still previewed at a dedicated route rather than at its own page. A
 * submission is a proposal, so it has no page to preview at, and `user-submissions` is create-only
 * for API clients, so there is no Event id to fetch back either: SahajCloud points it at
 * `/preview` and posts the render-ready shape as `previewEvent`. `SahajCloud#723` owns retiring
 * this last one; until it does, `'preview'` stays in `RESERVED_SLUGS`.
 *
 * ⚠ **The name is the CMS's own slug, so it moved with the collection** — SahajCloud#800/#801
 * folded `event-submissions` into `user-submissions`. It is only what `namesPreviewedDoc` matches
 * the posted message against, never read off the URL, and a stale spelling fails no build.
 */
export const LIVE_PREVIEW_COLLECTION = 'user-submissions'

/** The live-preview boot route. `RESERVED_SLUGS` reserves it, so it never reads as a region. */
export const LIVE_PREVIEW_PATH = '/preview'

/**
 * The query parameter naming what a session is previewing when the path cannot say it.
 *
 * A document is named by the path it publishes at. A CMS global has no path, so SahajCloud
 * points its panel at the atlas root and names the global here instead. See the CMS's
 * `src/globals/SahajAtlasTranslations/SahajAtlasTranslations.ts`.
 */
export const LIVE_PREVIEW_SCOPE_PARAM = 'scope'

/**
 * The scoped, document-less sessions, spelled as the CMS global's slug and WeMeditateWeb's
 * `LivePreviewScope`. ⚠ **Anything outside this union must read as an ordinary document session**,
 * which keeps MORE restraints, so a typo or renamed global never drops a guard. ⚠ **Second home**:
 * `readLivePreviewParams` (`boot.ts`) narrows against the same literal — add a member in both.
 */
type LivePreviewScope = 'clients' | 'sy-atlas-translations'

/**
 * What `applyRequestContext` (`config/api/client.ts`) calls last, for context that graph is
 * not allowed to carry. A type only — the build erases it, so no graph ships a byte of this.
 */
export type RequestDecorator = (url: URL, headers: Headers) => void

/**
 * What the widget knows about the session it is rendering under.
 *
 * ⚠ **`active` means VERIFIED, and nothing else may set it.** Everything gated on it is
 * destructive to an ordinary visitor: every `<a>` goes inert, navigation snaps back, all
 * queries pin to `staleTime: Infinity`, and every request — the registration create included —
 * gains `draft=true` and the credential header (`request.ts`). Since any path can now carry a token,
 * and the deploy's SPA fallback answers every path, a parameter being PRESENT
 * would make `sahajatlas.com/anything?live-preview=x` a link that silently bricks the page for
 * whoever it was sent to. See `boot.ts`.
 */
export type LivePreviewSession = {
  active: boolean
  /** The credential, held in memory only — never in the bundle, never in storage. */
  token: string | null
  /** The `/preview` boot route only: the submission being reviewed. */
  id: string | null
  /** What is being previewed, where no document is. `null` on every document session. */
  scope: LivePreviewScope | null
  /**
   * The one decorator `applyRequestContext` calls, `null` until `boot.ts` fills it.
   *
   * ⚠ **On the session on purpose, not a slot of its own** (#217): it is already a mutable
   * singleton with a closed writer list, so one list guards both opening a session and spending its
   * credential, and every reset that wipes the session disarms the credential with it.
   */
  decorateRequest: RequestDecorator | null
}

/** A session that unlocks nothing — the state every ordinary page view stays in. */
export const LIVE_PREVIEW_INACTIVE: LivePreviewSession = {
  active: false,
  token: null,
  id: null,
  scope: null,
  decorateRequest: null,
}

/**
 * The session the widget is in, right now. A mutable in-memory singleton, mirroring
 * `config/api/auth.ts` and `config/embed.ts`: boot session-state read where it is needed rather
 * than threaded through signatures. The token lives here and nowhere else — not in the bundle, not
 * in storage, and out of `location.href` again once `boot.ts` has scrubbed it.
 */
const livePreview: LivePreviewSession = { ...LIVE_PREVIEW_INACTIVE }

export default livePreview

/**
 * Whether a DOCUMENT is being previewed, which is what `LivePreviewController` needs to know.
 * Mirrors WeMeditateWeb's `useDocumentPreviewActive`.
 *
 * ⚠ **It selects the restraints, never the credential.** A scoped session has no document to be
 * navigated away from and no overlay to protect, so it takes neither the link guard nor the pinned
 * query defaults. It still sends `draft=true` (`request.ts`), which fetches an unpublished
 * translation, and still refuses a registration, because no preview may register anyone against a
 * draft event. Scoping `draft` per READ is a separate decision, left open by #211.
 */
export function documentPreviewActive(): boolean {
  return livePreview.active && livePreview.scope === null
}
