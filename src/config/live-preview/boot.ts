import livePreview, {
  LIVE_PREVIEW_INACTIVE,
  LIVE_PREVIEW_PARAM,
  LIVE_PREVIEW_PATH,
  LIVE_PREVIEW_SCOPE_PARAM,
  type LivePreviewSession,
} from './protocol'
import { previewRequestDecorator } from './request'
import { verifyLivePreviewToken } from './token'

/**
 * Live preview: opening the session, at boot, in the standalone build. Verifying a signature is
 * asynchronous and capturing cannot wait — `main.tsx` runs before React mounts and
 * `BrowserRouter` snapshots `window.location` there — so {@link captureLivePreview} stashes and
 * scrubs synchronously and opens nothing, and {@link activateLivePreview} verifies, then flips.
 */

/**
 * Removes the token from a URL string, leaving everything else untouched.
 *
 * ⚠ **Only the token.** The pathname now NAMES the document being previewed, so the old
 * `replaceState(null, '', '/preview')` — which dropped the whole query string and the hash
 * along with it — would throw away the very thing the session is about. It was invisible while
 * the target was always `/preview` and there was nothing else on the URL to lose.
 */
export function stripLivePreviewToken(href: string): string {
  try {
    const url = new URL(href)

    if (!url.searchParams.has(LIVE_PREVIEW_PARAM)) return href

    url.searchParams.delete(LIVE_PREVIEW_PARAM)

    return url.toString()
  } catch {
    return href
  }
}

/**
 * Reads a boot location into the session the URL is ASKING for, or `null` where it asks for none.
 * Pure: no `window`, no mutation, no crypto.
 *
 * ⚠ **`active` is false in every return, and that is the point of the function.** It reports an
 * unauthenticated claim; only `activateLivePreview`, having checked the signature, may flip the
 * flag. Returning `active: true` here makes the verify optional by construction.
 *
 * The document is named by the PATH, so nothing is read off the query but the token — and the id
 * on `/preview`, the one route SahajCloud still points at a document with no page of its own. That
 * route serves one collection, so the `?collection=` sent beside the id would be a second claim.
 */
export function readLivePreviewParams(pathname: string, search: string): LivePreviewSession | null {
  const params = new URLSearchParams(search)
  const token = params.get(LIVE_PREVIEW_PARAM)

  if (!token) return null

  // Read on every route, where the id is read only on `/preview`: a global is previewed at
  // whatever path its tab targets, and that path is an ordinary atlas one.
  const scope = params.get(LIVE_PREVIEW_SCOPE_PARAM)

  return {
    active: false,
    token,
    id: pathname === LIVE_PREVIEW_PATH ? params.get('id') : null,
    scope: scope === 'clients' || scope === 'sy-atlas-translations' ? scope : null,
    // ⚠ Capture DISARMS, and only {@link activateLivePreview} arms. A fresh token landing on
    // a page mid-session must not inherit the previous session's credential.
    decorateRequest: null,
  }
}

/**
 * Stashes the token and takes it out of `location.href`. Opens no session.
 *
 * Returns whether there is a token to verify — which is the only thing a caller may act on
 * before {@link activateLivePreview} has answered.
 *
 * `replaceState`, not `pushState`: the token must not become a history entry anyone can
 * navigate back to.
 *
 * ⚠ **`main.tsx` is the only caller, and that is a rule.** The scrub rewrites `window.location`;
 * from inside the embedded `<sahaj-atlas>` element that URL is the HOST page's. Nothing structural
 * stops an import into `Widget.tsx`, so `Widget.standalone.test.ts` asserts it.
 */
export function captureLivePreview(): boolean {
  const parsed = readLivePreviewParams(window.location.pathname, window.location.search)

  if (!parsed) return false

  Object.assign(livePreview, parsed)
  // ⚠ **Not "the token is out of the address bar" — in an iframe there is none.** What the scrub
  // buys is that the token leaves `location.href`, which any in-page script reads freely. A leaked
  // token grants nothing alone: SahajCloud's `createAccessConfig` runs `hasPermission` first, so
  // the exposure is a leaked token COMBINED with the browser-usable API key this widget ships.
  window.history.replaceState(window.history.state, '', stripLivePreviewToken(window.location.href))

  return true
}

/**
 * Verifies the stashed token and, only if it holds, opens the session.
 *
 * A refusal wipes the session rather than merely leaving `active` false: an unproven token is
 * not a credential, and leaving one in memory is how it eventually reaches a header.
 *
 * Never rejects. This runs at boot on a host of pages that have nothing to do with preview,
 * and a throw here would take the whole widget down over a stray query parameter.
 *
 * ⚠ **The gap before this FAILS CLOSED, and every reader depends on it.** The request decorator
 * gates on `active`, never on a token being present, and until this hangs it off the session there
 * is no decorator at all, so nothing can leave the browser while a token is merely stashed.
 */
export async function activateLivePreview(): Promise<boolean> {
  const { token } = livePreview

  if (!token) return false

  const verified = await verifyLivePreviewToken(token).catch(() => false)

  if (!verified) {
    Object.assign(livePreview, LIVE_PREVIEW_INACTIVE)

    return false
  }

  // ⚠ **Register before the flip, in the same synchronous step.** `active` is what every reader
  // gates on, so a request made between the two would be an open session that sends no
  // credential — a preview of published content, with nothing to see wrong.
  livePreview.decorateRequest = previewRequestDecorator
  livePreview.active = true

  return true
}
