// A native app showing the atlas in its own WebView (`docs/embedding.md` § "In a mobile app").
// The app injects one JavaScript channel, `window.SahajAtlasHost`, before any page script runs,
// and its presence is the whole signal: there is no URL parameter for it.

type Channel = { postMessage: (message: string) => unknown }

function channel(): Channel | undefined {
  if (typeof window === 'undefined') return undefined
  const host: Partial<Channel> | undefined = Reflect.get(window, 'SahajAtlasHost')

  // A page global that merely shares the name is not a channel.
  return typeof host?.postMessage === 'function' ? (host as Channel) : undefined
}

/** True inside a native app's WebView. */
export const inNativeHost = (): boolean => channel() !== undefined

/**
 * Sends `message` to the native host as one JSON string. False when there is none, or the bridge
 * threw. ⚠ Installed app releases cannot be updated: add message types, never change a shipped one.
 */
export function postToNativeHost(message: { type: 'share'; url: string; title?: string }): boolean {
  const host = channel()

  if (!host) return false

  try {
    host.postMessage(JSON.stringify(message))

    return true
  } catch {
    return false
  }
}
