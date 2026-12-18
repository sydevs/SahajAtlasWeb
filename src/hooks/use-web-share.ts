import { useCallback } from 'react'

import { useInNativeHost } from './use-native-host'

import { postToNativeHost } from '@/lib/native-host'

// This is the payload the native share sheet accepts.
// It is the subset of the DOM `ShareData` type this app populates: an event title and its canonical URL.
export type WebShareData = {
  title?: string
  url: string
}

/**
 * How a native share attempt ended.
 *
 * - `shared`: the sheet completed.
 * - `dismissed`: the viewer closed the sheet (`AbortError`). They saw it working, so the
 *   caller keeps offering it rather than opening the fallback targets.
 * - `unavailable`: the sheet could not open — no API, or the host page's
 *   `Permissions-Policy` refused it (`NotAllowedError`). The caller opens the targets, so the
 *   viewer is never stranded.
 */
export type WebShareOutcome = 'shared' | 'dismissed' | 'unavailable'

/**
 * An SSR-safe wrapper over the device's share sheet: `navigator.share`, detected by capability
 * (never user-agent sniffing), or a native app's own (`use-native-host.ts`), which wins because an
 * Android WebView has no `navigator.share`.
 *
 * `share` resolves to a `WebShareOutcome` and never rejects: a failure is a fallback signal. No
 * outcome comes back from the app, so a delivered message reads as `shared`.
 */
export function useWebShare(): {
  canShare: boolean
  share: (data: WebShareData) => Promise<WebShareOutcome>
} {
  const inApp = useInNativeHost()
  const canShare =
    inApp || (typeof navigator !== 'undefined' && typeof navigator.share === 'function')

  const share = useCallback(
    async (data: WebShareData): Promise<WebShareOutcome> => {
      if (inApp) {
        return postToNativeHost({ type: 'share', url: data.url, title: data.title })
          ? 'shared'
          : 'unavailable'
      }

      if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
        return 'unavailable'
      }

      try {
        await navigator.share(data)

        return 'shared'
      } catch (error) {
        // ⚠ Closing the macOS sheet rejects with `AbortError`. Treating that as a failure
        // replaced the working Share button with the fallback targets the moment the viewer
        // closed the sheet.
        return error instanceof DOMException && error.name === 'AbortError'
          ? 'dismissed'
          : 'unavailable'
      }
    },
    [inApp],
  )

  return { canShare, share }
}
