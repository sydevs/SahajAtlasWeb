import { useWidgetMode } from '@/config/mode'

// A native app showing the atlas in its own WebView (`docs/embedding.md` § "In a mobile app").
// The app injects one JavaScript channel, `window.SahajAtlasHost`, before any page script runs,
// and its presence is the whole signal: there is no URL parameter for it.

type Channel = { postMessage: (message: string) => unknown }

/** ⚠ Installed app releases cannot be updated: add message types, never change a shipped one. */
export type NativeHostMessage =
  | { type: 'share'; url: string; title?: string }
  /** `data` is the file's bytes in base64. */
  | { type: 'file'; name: string; mimeType: string; data: string }

function channel(): Channel | undefined {
  if (typeof window === 'undefined') return undefined
  const host: Partial<Channel> | undefined = Reflect.get(window, 'SahajAtlasHost')

  // A page global that merely shares the name is not a channel.
  return typeof host?.postMessage === 'function' ? (host as Channel) : undefined
}

/** Whether the page carries the channel. ⚠ Only our own page may ask: see `useInNativeHost`. */
export const hasNativeHost = (): boolean => channel() !== undefined

/**
 * True inside a native app's WebView, which opens the atlas as its own page.
 *
 * ⚠ A script embed shares the host page's `window`, so anywhere but our own page a global of that
 * name is the host's, and posting to it would hand a host script every Share and file.
 */
export function useInNativeHost(): boolean {
  return useWidgetMode().standalone && hasNativeHost()
}

/**
 * Sends `message` to the native host as one JSON string. False when there is none, or the bridge
 * threw. ⚠ Call it only where `useInNativeHost()` is true.
 */
export function postToNativeHost(message: NativeHostMessage): boolean {
  const host = channel()

  if (!host) return false

  try {
    host.postMessage(JSON.stringify(message))

    return true
  } catch {
    return false
  }
}
